/**
 * IRON CORE Acoustic Engine 2.0 — Physical Modal Modeling & Pre-Rendered Foley Buffer Bank
 *
 * Eliminates raw "AI/synth oscillator beep" artifacts by pre-rendering measured Bessel
 * circular plate eigenmodes (cast iron, machined titanium, ceramic) and Karplus-Strong
 * mechanical escapement impulses inside OfflineAudioContext once on audio unlock.
 *
 * Runtime playback triggers cached AudioBuffers with 4-slot Round-Robin micro-variations,
 * weight-coupled sub-mass physics, velocity-coupled dial ticks, and an AirPods-friendly
 * 3.6 kHz ear-fatigue notch filter.
 */

export type SoundProfileId = 'titanium' | 'raw-iron' | 'braun';

const PROFILE_STORAGE_KEY = 'ironcore_sound_profile_v1';

interface ProfileTuning {
  reverbMix: number;
  brightHz: number;
  clickPitch: number;
  ironWeight: number;
  saturationDrive: number;
  modeDecayScale: number;
}

const PROFILE_TUNINGS: Record<SoundProfileId, ProfileTuning> = {
  titanium: {
    reverbMix: 0.14,
    brightHz: 5200,
    clickPitch: 1.04,
    ironWeight: 1.0,
    saturationDrive: 1.45,
    modeDecayScale: 0.95,
  },
  'raw-iron': {
    reverbMix: 0.22,
    brightHz: 3900,
    clickPitch: 0.84,
    ironWeight: 1.38,
    saturationDrive: 2.05,
    modeDecayScale: 1.25,
  },
  braun: {
    reverbMix: 0.08,
    brightHz: 4600,
    clickPitch: 1.12,
    ironWeight: 0.72,
    saturationDrive: 1.12,
    modeDecayScale: 0.68,
  },
};

// Measured inharmonic circular plate Bessel eigenmode ratios (authentic cast iron & steel discs)
const PLATE_BESSEL_MODES: readonly { ratio: number; amp: number; decay: number }[] = [
  { ratio: 1.0, amp: 1.0, decay: 0.24 },
  { ratio: 1.593, amp: 0.76, decay: 0.19 },
  { ratio: 2.136, amp: 0.58, decay: 0.15 },
  { ratio: 2.296, amp: 0.44, decay: 0.13 },
  { ratio: 2.917, amp: 0.36, decay: 0.105 },
  { ratio: 3.599, amp: 0.26, decay: 0.085 },
  { ratio: 4.182, amp: 0.18, decay: 0.068 },
  { ratio: 5.404, amp: 0.11, decay: 0.05 },
];

// Machined titanium housing eigenmodes (crisp, dry, ultra-clean)
const TITANIUM_LOCK_MODES: readonly { ratio: number; amp: number; decay: number }[] = [
  { ratio: 1.0, amp: 0.92, decay: 0.085 },
  { ratio: 2.31, amp: 0.62, decay: 0.06 },
  { ratio: 3.84, amp: 0.38, decay: 0.042 },
  { ratio: 5.71, amp: 0.22, decay: 0.028 },
  { ratio: 7.92, amp: 0.12, decay: 0.018 },
];

let activeProfile: SoundProfileId = 'titanium';

function loadSavedProfile(): SoundProfileId {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
      if (raw === 'titanium' || raw === 'raw-iron' || raw === 'braun') {
        return raw;
      }
    }
  } catch {}
  return 'titanium';
}

activeProfile = loadSavedProfile();

export function getSoundProfile(): SoundProfileId {
  return activeProfile;
}

export function setSoundProfile(profile: SoundProfileId): void {
  activeProfile = profile;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PROFILE_STORAGE_KEY, profile);
    }
  } catch {}
  if (bus) {
    applyProfileToBus(bus, profile);
    void warmProfileBuffers(profile);
  }
}

interface AudioBus {
  ctx: AudioContext;
  masterGain: GainNode;
  dryGain: GainNode;
  wetGain: GainNode;
  convolver: ConvolverNode;
  toneFilter: BiquadFilterNode;
  airpodsNotch: BiquadFilterNode;
  shaper: WaveShaperNode;
  compressor: DynamicsCompressorNode;
}

interface ProfileBufferBank {
  ticks: AudioBuffer[];      // 4 Round-Robin Swiss watch / Braun escapement clicks
  clanks: AudioBuffer[];     // 4 Round-Robin physical Bessel-mode plate impacts
  latches: AudioBuffer[];    // 4 Round-Robin collar lock-pin transients
  snaps: AudioBuffer[];      // 4 Round-Robin machined set lock-in buffers
  undo: AudioBuffer | null;  // Reverse-envelope mechanical release click
}

let bus: AudioBus | null = null;
let unlockBound = false;
const profileBanks = new Map<SoundProfileId, ProfileBufferBank>();
const warmingProfiles = new Set<SoundProfileId>();
const rrCounters = { tick: 0, clank: 0, latch: 0, snap: 0 };

function nextRoundRobin(slot: keyof typeof rrCounters, len: number): number {
  if (len <= 1) return 0;
  const idx = rrCounters[slot] % len;
  rrCounters[slot] = (rrCounters[slot] + 1) % 1024;
  return idx;
}

function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return w.AudioContext || w.webkitAudioContext || null;
}

function getOfflineAudioContextCtor(): typeof OfflineAudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    OfflineAudioContext?: typeof OfflineAudioContext;
    webkitOfflineAudioContext?: typeof OfflineAudioContext;
  };
  return w.OfflineAudioContext || w.webkitOfflineAudioContext || null;
}

function makeWarmSaturationCurve(drive = 1.45): Float32Array<ArrayBuffer> {
  const samples = 512;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = Math.tanh(x * drive) / Math.tanh(drive);
  }
  return curve;
}

/**
 * Deterministic PRNG so physical micro-variations are repeatable, organic, and artifact-free.
 */
function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Short studio chamber impulse response (42ms tight gym-booth reflections, zero muddy reverb).
 */
function createStudioImpulse(ctx: BaseAudioContext, durationSec = 0.045): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(256, Math.floor(sampleRate * durationSec));
  const impulse = ctx.createBuffer(2, length, sampleRate);
  const rng = createSeededRng(0x1c078);

  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, 3.6);
      const raw = (rng() * 2 - 1) * env;
      lp = lp * 0.62 + raw * 0.38;
      data[i] = lp * (ch === 0 ? 0.24 : 0.21);
    }
    // Discrete early mechanical reflection taps (hard studio walls)
    const tap1 = Math.min(length - 1, Math.floor(sampleRate * (0.0045 + ch * 0.0008)));
    const tap2 = Math.min(length - 1, Math.floor(sampleRate * (0.0112 + ch * 0.0014)));
    data[tap1] += 0.32;
    data[tap2] -= 0.17;
  }
  return impulse;
}

/**
 * Karplus-Strong physical micro-pluck buffer (sounds like a real physical switch/detent, not a synth beep).
 */
function synthesizeKarplusClickBuffer(
  ctx: BaseAudioContext,
  baseHz: number,
  damping: number,
  durSec: number,
  seed: number,
  reverseEnv = false
): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.max(128, Math.floor(sr * durSec));
  const buf = ctx.createBuffer(1, len, sr);
  const out = buf.getChannelData(0);
  const rng = createSeededRng(seed);

  const delayLen = Math.max(8, Math.min(256, Math.round(sr / Math.max(180, baseHz))));
  const ring = new Float32Array(delayLen);

  // Exciter mallet burst: filtered physical contact transient (not pure white noise)
  let prevNoise = 0;
  for (let i = 0; i < delayLen; i++) {
    const u = i / delayLen;
    const malletEnv = Math.sin(u * Math.PI);
    const n = (rng() * 2 - 1) * 0.6 + prevNoise * 0.4;
    prevNoise = n;
    ring[i] = n * malletEnv;
  }

  let ptr = 0;
  let dcPrevIn = 0;
  let dcPrevOut = 0;

  for (let i = 0; i < len; i++) {
    const cur = ring[ptr];
    const next = ring[(ptr + 1) % delayLen];
    // Averaging low-pass string/cavity loss filter
    const filtered = (cur * 0.55 + next * 0.45) * damping;
    ring[ptr] = filtered;
    ptr = (ptr + 1) % delayLen;

    // Subtle DC blocker for ultra-clean transient
    const hp = cur - dcPrevIn + 0.96 * dcPrevOut;
    dcPrevIn = cur;
    dcPrevOut = hp;

    const env = reverseEnv
      ? Math.pow(i / len, 0.55) * Math.pow(1 - i / len, 1.9) * 2.4
      : Math.pow(1 - i / len, 2.2);
    out[i] = Math.tanh(hp * env * 1.45);
  }
  return buf;
}

/**
 * OfflineAudioContext Physical Modal Renderer:
 * Excites a bank of measured Bessel eigenmodes with a physical strike impulse + micro-rattle.
 */
async function renderModalPlateBuffer(
  tuning: ProfileTuning,
  baseHz: number,
  modes: readonly { ratio: number; amp: number; decay: number }[],
  durSec: number,
  seed: number,
  includeBounce: boolean,
  subMassHz = 96
): Promise<AudioBuffer | null> {
  const OfflineCtor = getOfflineAudioContextCtor();
  if (!OfflineCtor) return null;

  const sampleRate = 44100;
  const frameCount = Math.max(2048, Math.floor(sampleRate * durSec));
  const off = new OfflineCtor(1, frameCount, sampleRate);
  const rng = createSeededRng(seed);

  const master = off.createGain();
  master.gain.value = 0.85;

  const bodyFilter = off.createBiquadFilter();
  bodyFilter.type = 'lowpass';
  bodyFilter.frequency.value = tuning.brightHz;

  const shaper = off.createWaveShaper();
  shaper.curve = makeWarmSaturationCurve(tuning.saturationDrive);

  bodyFilter.connect(shaper);
  shaper.connect(master);
  master.connect(off.destination);

  // 1. Physical contact impact transient (short Karplus strike)
  const strikeBuf = synthesizeKarplusClickBuffer(
    off,
    baseHz * 2.4,
    0.86,
    0.022,
    seed + 17
  );
  const strikeSrc = off.createBufferSource();
  strikeSrc.buffer = strikeBuf;
  const strikeGain = off.createGain();
  strikeGain.gain.value = 0.52 * tuning.ironWeight;
  strikeSrc.connect(strikeGain);
  strikeGain.connect(bodyFilter);
  strikeSrc.start(0);

  // 2. Sub-mass body thump (physical weight seating on steel sleeve)
  if (subMassHz > 0) {
    const subOsc = off.createOscillator();
    const subGain = off.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(subMassHz * 1.45, 0);
    subOsc.frequency.exponentialRampToValueAtTime(Math.max(36, subMassHz * 0.52), 0.075);
    subGain.gain.setValueAtTime(0.0001, 0);
    subGain.gain.linearRampToValueAtTime(0.32 * tuning.ironWeight, 0.0025);
    subGain.gain.exponentialRampToValueAtTime(0.0001, 0.095);
    subOsc.connect(subGain);
    subGain.connect(bodyFilter);
    subOsc.start(0);
    subOsc.stop(0.11);
  }

  // 3. Inharmonic physical modal partials (each mode rings independently with natural pitch micro-drift)
  const exciteModalSet = (startOffset: number, gainScale: number) => {
    for (let mIdx = 0; mIdx < modes.length; mIdx++) {
      const m = modes[mIdx];
      const jitter = 0.985 + rng() * 0.03;
      const freq = baseHz * m.ratio * jitter;
      if (freq > sampleRate * 0.44) continue;

      const decay = Math.max(0.014, m.decay * tuning.modeDecayScale * (0.9 + rng() * 0.2));
      const osc = off.createOscillator();
      const g = off.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * 1.008, startOffset);
      osc.frequency.exponentialRampToValueAtTime(freq, startOffset + Math.min(0.018, decay * 0.35));

      const peak = (m.amp * 0.095 * gainScale) / Math.sqrt(modes.length * 0.42);
      g.gain.setValueAtTime(0.0001, startOffset);
      g.gain.linearRampToValueAtTime(peak, startOffset + 0.0014);
      g.gain.exponentialRampToValueAtTime(0.0001, startOffset + decay);

      osc.connect(g);
      g.connect(bodyFilter);
      osc.start(startOffset);
      osc.stop(startOffset + decay + 0.01);
    }
  };

  exciteModalSet(0, 1.0);

  // 4. Secondary micro-bounce settling against steel collar 22–28ms later
  if (includeBounce) {
    const bounceAt = 0.021 + rng() * 0.007;
    exciteModalSet(bounceAt, 0.36);
    const bounceStrike = off.createBufferSource();
    bounceStrike.buffer = synthesizeKarplusClickBuffer(
      off,
      baseHz * 3.1,
      0.8,
      0.014,
      seed + 91
    );
    const bg = off.createGain();
    bg.gain.value = 0.24 * tuning.ironWeight;
    bounceStrike.connect(bg);
    bg.connect(bodyFilter);
    bounceStrike.start(bounceAt);
  }

  try {
    return await off.startRendering();
  } catch {
    return null;
  }
}

async function warmProfileBuffers(profile: SoundProfileId): Promise<void> {
  if (profileBanks.has(profile) || warmingProfiles.has(profile)) return;
  if (!bus) return;
  warmingProfiles.add(profile);

  const tuning = PROFILE_TUNINGS[profile];
  const ctx = bus.ctx;
  const seedBase = profile === 'titanium' ? 101 : profile === 'raw-iron' ? 202 : 303;

  try {
    // 1. Synchronous Karplus-Strong escapement ticks (instant availability, zero async wait)
    const ticks: AudioBuffer[] = [];
    for (let i = 0; i < 4; i++) {
      const pitchShift = 0.94 + i * 0.04;
      const baseHz = (profile === 'braun' ? 1680 : profile === 'raw-iron' ? 1120 : 1460) * tuning.clickPitch * pitchShift;
      const damping = profile === 'braun' ? 0.72 : 0.81;
      ticks.push(synthesizeKarplusClickBuffer(ctx, baseHz, damping, 0.019, seedBase * 11 + i * 37));
    }
    const undo = synthesizeKarplusClickBuffer(ctx, 880 * tuning.clickPitch, 0.78, 0.028, seedBase * 99, true);

    // 2. Async OfflineAudioContext modal synthesis for plates, latches & set locks
    const clankPromises = Array.from({ length: 4 }, (_, i) =>
      renderModalPlateBuffer(
        tuning,
        (profile === 'raw-iron' ? 255 : 315) * (0.96 + i * 0.025),
        PLATE_BESSEL_MODES,
        0.32,
        seedBase * 100 + i * 53,
        true,
        profile === 'raw-iron' ? 84 : 104
      )
    );
    const latchPromises = Array.from({ length: 4 }, (_, i) =>
      renderModalPlateBuffer(
        tuning,
        (profile === 'braun' ? 1320 : 1140) * (0.97 + i * 0.02),
        TITANIUM_LOCK_MODES,
        0.13,
        seedBase * 200 + i * 41,
        true,
        0
      )
    );
    const snapPromises = Array.from({ length: 4 }, (_, i) =>
      renderModalPlateBuffer(
        tuning,
        (profile === 'braun' ? 680 : 540) * (0.97 + i * 0.022),
        TITANIUM_LOCK_MODES,
        0.22,
        seedBase * 300 + i * 67,
        false,
        profile === 'raw-iron' ? 88 : 112
      )
    );

    const [clanksRaw, latchesRaw, snapsRaw] = await Promise.all([
      Promise.all(clankPromises),
      Promise.all(latchPromises),
      Promise.all(snapPromises),
    ]);

    profileBanks.set(profile, {
      ticks,
      clanks: clanksRaw.filter((b): b is AudioBuffer => Boolean(b)),
      latches: latchesRaw.filter((b): b is AudioBuffer => Boolean(b)),
      snaps: snapsRaw.filter((b): b is AudioBuffer => Boolean(b)),
      undo,
    });
  } catch {
    // Graceful fallback remains active if OfflineAudioContext fails
  } finally {
    warmingProfiles.delete(profile);
  }
}

function applyProfileToBus(b: AudioBus, profile: SoundProfileId): void {
  const t = PROFILE_TUNINGS[profile];
  const now = b.ctx.currentTime;
  try {
    b.wetGain.gain.setTargetAtTime(t.reverbMix, now, 0.02);
    b.dryGain.gain.setTargetAtTime(1 - t.reverbMix * 0.3, now, 0.02);
    b.toneFilter.frequency.setTargetAtTime(t.brightHz, now, 0.02);
    b.shaper.curve = makeWarmSaturationCurve(t.saturationDrive);
  } catch {}
}

function getBus(): AudioBus | null {
  const Ctor = getAudioContextCtor();
  if (!Ctor) return null;

  if (!bus) {
    try {
      const ctx = new Ctor();
      const masterGain = ctx.createGain();
      masterGain.gain.value = 0.88;

      const dryGain = ctx.createGain();
      const wetGain = ctx.createGain();
      const convolver = ctx.createConvolver();
      convolver.buffer = createStudioImpulse(ctx, 0.045);

      // Gentle AirPods / in-ear anti-fatigue notch around 3.6 kHz so clicks never feel sharp over music
      const airpodsNotch = ctx.createBiquadFilter();
      airpodsNotch.type = 'peaking';
      airpodsNotch.frequency.value = 3600;
      airpodsNotch.Q.value = 1.4;
      airpodsNotch.gain.value = -4.2;

      const shaper = ctx.createWaveShaper();
      shaper.curve = makeWarmSaturationCurve(1.45);
      shaper.oversample = '2x';

      const toneFilter = ctx.createBiquadFilter();
      toneFilter.type = 'lowpass';
      toneFilter.frequency.value = 5200;
      toneFilter.Q.value = 0.65;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 16;
      compressor.ratio.value = 3.2;
      compressor.attack.value = 0.002;
      compressor.release.value = 0.085;

      dryGain.connect(airpodsNotch);
      wetGain.connect(convolver);
      convolver.connect(airpodsNotch);

      airpodsNotch.connect(shaper);
      shaper.connect(toneFilter);
      toneFilter.connect(compressor);
      compressor.connect(masterGain);
      masterGain.connect(ctx.destination);

      bus = {
        ctx,
        masterGain,
        dryGain,
        wetGain,
        convolver,
        toneFilter,
        airpodsNotch,
        shaper,
        compressor,
      };
      applyProfileToBus(bus, activeProfile);
      void warmProfileBuffers(activeProfile);
    } catch {
      return null;
    }
  }

  if (bus.ctx.state === 'suspended') {
    void bus.ctx.resume().catch(() => {});
  }
  return bus;
}

function connectWithPan(b: AudioBus, node: AudioNode, pan = 0, wetScale = 1): void {
  const safePan = Math.max(-0.55, Math.min(0.55, pan));
  if (typeof b.ctx.createStereoPanner === 'function') {
    const panner = b.ctx.createStereoPanner();
    panner.pan.setValueAtTime(safePan, b.ctx.currentTime);
    node.connect(panner);
    panner.connect(b.dryGain);
    if (wetScale > 0) {
      const send = b.ctx.createGain();
      send.gain.value = wetScale;
      panner.connect(send);
      send.connect(b.wetGain);
    }
  } else {
    node.connect(b.dryGain);
    if (wetScale > 0) node.connect(b.wetGain);
  }
}

function playCachedBuffer(
  b: AudioBus,
  buffer: AudioBuffer,
  gainVal: number,
  playbackRate = 1.0,
  pan = 0,
  wetScale = 0.25,
  startOffset = 0,
  lowpassHz?: number
): void {
  const src = b.ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.setValueAtTime(Math.max(0.55, Math.min(1.85, playbackRate)), b.ctx.currentTime + startOffset);

  const g = b.ctx.createGain();
  g.gain.setValueAtTime(gainVal, b.ctx.currentTime + startOffset);

  if (lowpassHz) {
    const lp = b.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(lowpassHz, b.ctx.currentTime + startOffset);
    src.connect(lp);
    lp.connect(g);
  } else {
    src.connect(g);
  }

  connectWithPan(b, g, pan, wetScale);
  src.start(b.ctx.currentTime + startOffset);
}

/**
 * Unlocks iOS Safari WebAudio silently on first user gesture and pre-warms physical modal buffers.
 */
export function initAudioUnlock(): void {
  if (unlockBound || typeof window === 'undefined') return;
  unlockBound = true;

  const unlock = () => {
    const b = getBus();
    if (!b) return;
    try {
      const silent = b.ctx.createBuffer(1, 1, 22050);
      const src = b.ctx.createBufferSource();
      src.buffer = silent;
      src.connect(b.ctx.destination);
      src.start(0);
      if (b.ctx.state === 'suspended') {
        void b.ctx.resume().catch(() => {});
      }
      void warmProfileBuffers(activeProfile);
    } catch {}
    window.removeEventListener('touchstart', unlock);
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('click', unlock);
  };

  window.addEventListener('touchstart', unlock, { passive: true });
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('click', unlock, { passive: true });

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && bus && bus.ctx.state === 'suspended') {
        void bus.ctx.resume().catch(() => {});
      }
    });
  }
}

/**
 * 1. Physical Horological Escapement / Braun Switch Detent Click
 * Velocity-coupled: fast PrecisionDial flicks sound brighter and tighter; slow turns sound denser.
 */
export function playMechanicalTick(enabled = true, velocity = 0.45): void {
  if (!enabled) return;
  const b = getBus();
  if (!b) return;
  try {
    const bank = profileBanks.get(activeProfile);
    const v = Math.max(0, Math.min(1, velocity));
    const jitter = 0.97 + Math.random() * 0.06;
    const pan = (Math.random() - 0.5) * 0.16;

    if (bank && bank.ticks.length > 0) {
      const buf = bank.ticks[nextRoundRobin('tick', bank.ticks.length)];
      const rate = (0.9 + v * 0.24) * jitter;
      const gain = (activeProfile === 'braun' ? 0.22 : 0.3) * (0.78 + v * 0.3);
      playCachedBuffer(b, buf, gain, rate, pan, 0.08, 0, 2600 + v * 2800);
      return;
    }

    // Instant first-tap Karplus fallback before async bank finishes warming
    const instantBuf = synthesizeKarplusClickBuffer(b.ctx, 1420 * jitter, 0.78, 0.017, Date.now() & 0xffff);
    playCachedBuffer(b, instantBuf, 0.24, 1.0, pan, 0.06);
  } catch {}
}

/**
 * 2. Physical Bessel-Mode Barbell Plate Clank (weight-coupled mass physics)
 */
export function playPlateClank(enabled = true, pitchMultiplier = 1, weightKg = 100): void {
  if (!enabled) return;
  const b = getBus();
  if (!b) return;
  try {
    const bank = profileBanks.get(activeProfile);
    const t = PROFILE_TUNINGS[activeProfile];
    const massFactor = Math.max(0.75, Math.min(1.25, 1.12 - (Math.min(240, Math.max(20, weightKg)) / 240) * 0.34));
    const pm = Math.max(0.68, Math.min(1.42, pitchMultiplier * massFactor));
    const pan = (Math.random() - 0.5) * 0.24;

    if (bank && bank.clanks.length > 0) {
      const buf = bank.clanks[nextRoundRobin('clank', bank.clanks.length)];
      playCachedBuffer(b, buf, 0.78 * t.ironWeight, pm, pan, 0.26);
      return;
    }

    // Fallback instant metallic strike
    const instantBuf = synthesizeKarplusClickBuffer(b.ctx, 360 * pm, 0.93, 0.12, (Date.now() & 0xffff) + 7);
    playCachedBuffer(b, instantBuf, 0.48, pm, pan, 0.22);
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
    const bank = profileBanks.get(activeProfile);
    if (bank && bank.latches.length > 0) {
      const buf = bank.latches[nextRoundRobin('latch', bank.latches.length)];
      playCachedBuffer(b, buf, 0.62, 0.98 + Math.random() * 0.05, 0.06, 0.14);
      return;
    }
    const instantBuf = synthesizeKarplusClickBuffer(b.ctx, 1280, 0.82, 0.035, (Date.now() & 0xffff) + 19);
    playCachedBuffer(b, instantBuf, 0.36, 1.0, 0.06, 0.12);
  } catch {}
}

/**
 * 4. Weight-Scaled Titanium Lock-In (Completing a Set)
 * 60 kg sounds tight & compact; 140–220 kg adds deep calibrated mass resonance + micro-settle.
 */
export function playSetSnap(enabled = true, weightKg = 80): void {
  if (!enabled) return;
  const b = getBus();
  if (!b) return;
  try {
    const bank = profileBanks.get(activeProfile);
    const t = PROFILE_TUNINGS[activeProfile];
    const clampedW = Math.max(0, Math.min(260, weightKg || 60));
    const heavyRatio = clampedW / 220; // 0..1+
    const rate = Math.max(0.76, 1.08 - heavyRatio * 0.28);

    if (bank && bank.snaps.length > 0) {
      const buf = bank.snaps[nextRoundRobin('snap', bank.snaps.length)];
      playCachedBuffer(b, buf, 0.66 * (0.88 + heavyRatio * 0.24), rate, 0, 0.18);
    } else {
      const instantBuf = synthesizeKarplusClickBuffer(b.ctx, 640 * rate, 0.86, 0.06, Date.now() & 0xffff);
      playCachedBuffer(b, instantBuf, 0.42, rate, 0, 0.14);
    }

    // For heavy working sets (>= 100 kg), layer subtle physical barbell sleeve settle 28ms later
    if (clampedW >= 100 && bank && bank.clanks.length > 0) {
      const clank = bank.clanks[nextRoundRobin('clank', bank.clanks.length)];
      const settleGain = Math.min(0.32, 0.12 + ((clampedW - 100) / 140) * 0.18) * t.ironWeight;
      playCachedBuffer(b, clank, settleGain, 0.88, -0.08, 0.2, 0.028, 2800);
    }
  } catch {}
}

/**
 * 5. Reverse-Envelope Mechanical Release (Undo action in Dynamic Island)
 */
export function playUndoTick(enabled = true): void {
  if (!enabled) return;
  const b = getBus();
  if (!b) return;
  try {
    const bank = profileBanks.get(activeProfile);
    const buf = bank?.undo || synthesizeKarplusClickBuffer(b.ctx, 840, 0.78, 0.028, 991, true);
    playCachedBuffer(b, buf, 0.34, 0.96, -0.05, 0.08);
  } catch {}
}

/**
 * 6. Precision Chronometer Countdown Pulse (3, 2, 1 before next set)
 */
export function playCountdownTick(enabled = true, secondsLeft = 3): void {
  if (!enabled) return;
  const b = getBus();
  if (!b) return;
  try {
    const bank = profileBanks.get(activeProfile);
    const isFinal = secondsLeft <= 1;
    if (bank && bank.ticks.length > 0) {
      const buf = bank.ticks[nextRoundRobin('tick', bank.ticks.length)];
      playCachedBuffer(b, buf, isFinal ? 0.42 : 0.28, isFinal ? 1.28 : 1.0, 0, 0.14);
    }
    // Ultra-clean short titanium ping (single pure resonant harmonic, zero synth sweep)
    const now = b.ctx.currentTime;
    const osc = b.ctx.createOscillator();
    const g = b.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isFinal ? 1318.5 : 880, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(isFinal ? 0.075 : 0.045, now + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, now + (isFinal ? 0.11 : 0.065));
    osc.connect(g);
    connectWithPan(b, g, 0, 0.18);
    osc.start(now);
    osc.stop(now + 0.12);
  } catch {}
}

/**
 * 7. AirPods-Friendly Rest Complete Signature (Mechanical Double-Latch + Restrained Titanium Overtone)
 */
export function playRestCompleteChime(enabled = true): void {
  if (!enabled) return;
  const b = getBus();
  if (!b) return;
  try {
    const bank = profileBanks.get(activeProfile);
    if (bank && bank.latches.length > 0) {
      playCachedBuffer(b, bank.latches[0], 0.44, 0.95, -0.1, 0.16, 0);
      playCachedBuffer(b, bank.latches[1 % bank.latches.length], 0.52, 1.12, 0.1, 0.2, 0.095);
    }

    const now = b.ctx.currentTime;
    // Two restrained titanium bell partials (D5 -> A5 fifth, dry & non-intrusive over music)
    const tones = [
      { freq: 587.33, at: 0, dur: 0.28, gain: 0.095, pan: -0.1 },
      { freq: 880.0, at: 0.095, dur: 0.42, gain: 0.11, pan: 0.1 },
    ];
    for (const tone of tones) {
      const osc = b.ctx.createOscillator();
      const g = b.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(tone.freq, now + tone.at);
      g.gain.setValueAtTime(0.0001, now + tone.at);
      g.gain.linearRampToValueAtTime(tone.gain, now + tone.at + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + tone.at + tone.dur);
      osc.connect(g);
      connectWithPan(b, g, tone.pan, 0.28);
      osc.start(now + tone.at);
      osc.stop(now + tone.at + tone.dur + 0.02);
    }
  } catch {}
}

/**
 * 8. Brand Signature PR / Workout Complete Lock (Heavy Calibrated Plate Lock + Warm Titanium Harmonic)
 * Zero gamified fanfare — pure industrial luxury lock-in.
 */
export function playPrChord(enabled = true): void {
  if (!enabled) return;
  const b = getBus();
  if (!b) return;
  try {
    const bank = profileBanks.get(activeProfile);
    if (bank && bank.clanks.length > 0) {
      playCachedBuffer(b, bank.clanks[0], 0.62, 0.88, -0.06, 0.24, 0);
    }
    if (bank && bank.latches.length > 0) {
      playCachedBuffer(b, bank.latches[0], 0.5, 1.08, 0.08, 0.18, 0.085);
    }

    const now = b.ctx.currentTime;
    // Deep D3 foundation + open A4 & D5 titanium partials
    const partials = [
      { freq: 293.66, at: 0.015, dur: 0.52, gain: 0.085, pan: 0 },
      { freq: 440.0, at: 0.085, dur: 0.58, gain: 0.075, pan: -0.14 },
      { freq: 587.33, at: 0.145, dur: 0.68, gain: 0.07, pan: 0.14 },
    ];
    for (const p of partials) {
      const osc = b.ctx.createOscillator();
      const g = b.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.freq, now + p.at);
      g.gain.setValueAtTime(0.0001, now + p.at);
      g.gain.linearRampToValueAtTime(p.gain, now + p.at + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, now + p.at + p.dur);
      osc.connect(g);
      connectWithPan(b, g, p.pan, 0.34);
      osc.start(now + p.at);
      osc.stop(now + p.at + p.dur + 0.03);
    }
  } catch {}
}
