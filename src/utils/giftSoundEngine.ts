/**
 * Production Gift Animation Sound Engine (Web Audio API)
 *
 * All 7 production WebM gift animations are VP9 video-only (verified via ffprobe: 0 audio tracks).
 * This module provides bespoke, studio-quality synthesized cinematic soundscapes synchronized
 * with each gift animation, with automatic user-gesture AudioContext unlock, smooth fade-out,
 * volume/mute reactivity, and zero interference with Agora / WebRTC live voice audio.
 */

export interface GiftSoundOptions {
  volume?: number;
  durationSec?: number;
  /** When true (inside Party Room / Live Stream), uses voice-safe EQ, soft limiter, and lower headroom so AEC/AGC never ducks live voices */
  voiceSafeMix?: boolean;
}

export interface GiftSoundHandle {
  stop: () => void;
  setVolume: (volume: number) => void;
}

let sharedAudioCtx: AudioContext | null = null;
let unlockListenersAttached = false;

function getAudioContextClass(): (typeof AudioContext) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return w.AudioContext || w.webkitAudioContext || null;
}

function ensureAudioContext(): AudioContext | null {
  const Ctx = getAudioContextClass();
  if (!Ctx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    try {
      sharedAudioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  return sharedAudioCtx;
}

/**
 * Unlocks the shared Web Audio context on the first user interaction anywhere in the app
 * so hosts, seated guests, and audience viewers immediately hear gift sounds when gifts arrive.
 */
export function initGiftSoundUnlock(): void {
  if (typeof window === 'undefined' || unlockListenersAttached) return;
  unlockListenersAttached = true;

  const unlock = () => {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  };

  const events: Array<keyof WindowEventMap> = ['pointerdown', 'touchstart', 'click', 'keydown'];
  events.forEach((evt) => {
    window.addEventListener(evt, unlock, { passive: true, capture: true });
  });
}

// Auto-bind unlock listeners on module load in browser environments
if (typeof window !== 'undefined') {
  initGiftSoundUnlock();
}

function createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const frameCount = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, frameCount, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frameCount; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

interface SoundBuilderCtx {
  ctx: AudioContext;
  master: GainNode;
  now: number;
  duration: number;
  nodes: AudioNode[];
  sources: AudioScheduledSourceNode[];
}

function playTone(
  b: SoundBuilderCtx,
  freq: number,
  startOffset: number,
  dur: number,
  options: {
    type?: OscillatorType;
    gain?: number;
    endFreq?: number;
    attack?: number;
    filterFreq?: number;
    detune?: number;
  } = {}
) {
  const { ctx, master, now, nodes, sources } = b;
  const t0 = now + Math.max(0, startOffset);
  const t1 = t0 + Math.max(0.04, dur);
  const peak = Math.max(0.001, options.gain ?? 0.16);
  const attack = Math.min(dur * 0.45, options.attack ?? 0.03);

  const osc = ctx.createOscillator();
  osc.type = options.type ?? 'sine';
  osc.frequency.setValueAtTime(Math.max(25, freq), t0);
  if (options.endFreq && options.endFreq > 0) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, options.endFreq), t1);
  }
  if (options.detune) {
    osc.detune.setValueAtTime(options.detune, t0);
  }

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.linearRampToValueAtTime(peak, t0 + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, t1);

  if (options.filterFreq) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(options.filterFreq, t0);
    osc.connect(filter);
    filter.connect(env);
    nodes.push(filter);
  } else {
    osc.connect(env);
  }

  env.connect(master);
  osc.start(t0);
  osc.stop(t1 + 0.04);

  sources.push(osc);
  nodes.push(env);
}

function playNoiseSweep(
  b: SoundBuilderCtx,
  startOffset: number,
  dur: number,
  options: {
    startFreq: number;
    endFreq: number;
    filterType?: BiquadFilterType;
    q?: number;
    gain?: number;
  }
) {
  const { ctx, master, now, nodes, sources } = b;
  const t0 = now + Math.max(0, startOffset);
  const t1 = t0 + Math.max(0.08, dur);
  const peak = Math.max(0.001, options.gain ?? 0.14);

  const src = ctx.createBufferSource();
  src.buffer = createNoiseBuffer(ctx, dur + 0.1);

  const filter = ctx.createBiquadFilter();
  filter.type = options.filterType ?? 'bandpass';
  filter.Q.setValueAtTime(options.q ?? 2.2, t0);
  filter.frequency.setValueAtTime(Math.max(40, options.startFreq), t0);
  filter.frequency.exponentialRampToValueAtTime(Math.max(40, options.endFreq), t1);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.linearRampToValueAtTime(peak, t0 + Math.min(0.18, dur * 0.35));
  env.gain.exponentialRampToValueAtTime(0.0001, t1);

  src.connect(filter);
  filter.connect(env);
  env.connect(master);

  src.start(t0);
  src.stop(t1 + 0.05);

  sources.push(src);
  nodes.push(filter, env);
}

function scheduleGiftScore(giftId: string, b: SoundBuilderCtx) {
  const id = (giftId || '').toLowerCase();

  if (id.includes('butterfly')) {
    // Enchanted Butterfly: ethereal fairy harp arpeggio + shimmering wing flutter
    playNoiseSweep(b, 0.0, 1.3, { startFreq: 1800, endFreq: 4200, filterType: 'bandpass', q: 3.5, gain: 0.08 });
    const notes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1318.51, 1567.98, 1975.53, 1567.98, 2093.0];
    notes.forEach((f, idx) => {
      playTone(b, f, idx * 0.16, 1.25, { type: 'sine', gain: 0.13, attack: 0.02 });
      playTone(b, f * 2, idx * 0.16 + 0.03, 0.75, { type: 'triangle', gain: 0.045, attack: 0.015 });
    });
    // Second magical shimmer phrase
    const shimmer = [1046.5, 1318.51, 1567.98, 1975.53, 2349.32, 2637.02];
    shimmer.forEach((f, idx) => {
      playTone(b, f, 2.0 + idx * 0.19, 1.35, { type: 'sine', gain: 0.1, attack: 0.03 });
    });
    playTone(b, 523.25, 0.2, 3.8, { type: 'sine', gain: 0.09, attack: 0.6 });
    playTone(b, 783.99, 0.25, 3.8, { type: 'sine', gain: 0.07, attack: 0.6 });
    return;
  }

  if (id.includes('dancer') || id.includes('party')) {
    // Party Dancer: energetic club synth groove + punchy bass + festive melody
    const tempoStep = 0.24;
    const bassLine = [110, 110, 146.83, 130.81, 110, 110, 164.81, 146.83, 110, 110, 146.83, 164.81, 196.0, 164.81, 146.83, 130.81];
    const leadLine = [440, 523.25, 659.25, 587.33, 659.25, 783.99, 880, 783.99];
    bassLine.forEach((f, i) => {
      const t = i * tempoStep;
      if (t >= b.duration - 0.3) return;
      // Kick punch on even beats
      if (i % 2 === 0) {
        playTone(b, 125, t, 0.19, { type: 'sine', endFreq: 42, gain: 0.24, attack: 0.006 });
      } else {
        playNoiseSweep(b, t, 0.09, { startFreq: 5200, endFreq: 8500, filterType: 'highpass', q: 1, gain: 0.07 });
      }
      playTone(b, f, t, 0.21, { type: 'sawtooth', gain: 0.1, filterFreq: 680, attack: 0.01 });
    });
    leadLine.forEach((f, i) => {
      const t = 0.12 + i * (tempoStep * 2);
      if (t >= b.duration - 0.3) return;
      playTone(b, f, t, 0.38, { type: 'triangle', gain: 0.14, attack: 0.015 });
      playTone(b, f * 1.5, t + 0.04, 0.28, { type: 'sine', gain: 0.07, attack: 0.015 });
    });
    return;
  }

  if (id.includes('heart') || id.includes('love')) {
    // Heart of Love: romantic warm pad swell + gentle heartbeat + bell glissando
    // Soft heartbeat pulse
    [0.05, 0.32, 1.35, 1.62, 2.65, 2.92].forEach((t) => {
      if (t >= b.duration - 0.3) return;
      playTone(b, 92, t, 0.22, { type: 'sine', endFreq: 46, gain: 0.19, attack: 0.01 });
    });
    // Lush Fmaj7 -> Cmaj9 warm chord pads
    [349.23, 440, 523.25, 659.25].forEach((f) => {
      playTone(b, f, 0.08, 2.4, { type: 'sine', gain: 0.085, attack: 0.45 });
    });
    [261.63, 392.0, 493.88, 587.33, 659.25].forEach((f) => {
      playTone(b, f, 2.0, 2.5, { type: 'sine', gain: 0.08, attack: 0.45 });
    });
    // Sparkle bells
    [880, 1046.5, 1318.51, 1567.98, 1760, 2093].forEach((f, idx) => {
      playTone(b, f, 0.55 + idx * 0.26, 1.15, { type: 'triangle', gain: 0.09, attack: 0.02 });
    });
    return;
  }

  if (id.includes('supercar') || id.includes('car')) {
    // Neon Supercar: futuristic twin-turbo engine rev + neon flyby whoosh + synth power chord
    // Ignition & rev 1
    playTone(b, 62, 0.0, 1.35, { type: 'sawtooth', endFreq: 215, gain: 0.16, filterFreq: 720, attack: 0.08 });
    playTone(b, 124, 0.0, 1.35, { type: 'sawtooth', endFreq: 430, gain: 0.09, filterFreq: 1200, attack: 0.1, detune: 8 });
    // Turbo boost gear shift & flyby swoosh
    playNoiseSweep(b, 0.85, 1.7, { startFreq: 320, endFreq: 3600, filterType: 'bandpass', q: 1.8, gain: 0.18 });
    playTone(b, 140, 1.25, 1.9, { type: 'sawtooth', endFreq: 340, gain: 0.15, filterFreq: 1450, attack: 0.06 });
    playTone(b, 280, 1.25, 1.9, { type: 'triangle', endFreq: 680, gain: 0.1, attack: 0.08 });
    // High-speed Doppler fade & neon synth stab
    playNoiseSweep(b, 2.4, 1.6, { startFreq: 2800, endFreq: 240, filterType: 'lowpass', q: 1.2, gain: 0.15 });
    [220, 329.63, 440, 659.25].forEach((f, idx) => {
      playTone(b, f, 2.7 + idx * 0.08, 1.7, { type: 'triangle', gain: 0.1, filterFreq: 1800, attack: 0.04 });
    });
    return;
  }

  if (id.includes('proposal') || id.includes('royal')) {
    // Royal Proposal: majestic orchestral fanfare + crystalline diamond chime cascade
    // Fanfare brass chord 1 (G major)
    [196.0, 293.66, 392.0, 493.88].forEach((f) => {
      playTone(b, f, 0.05, 1.5, { type: 'sawtooth', gain: 0.075, filterFreq: 1150, attack: 0.14 });
      playTone(b, f, 0.05, 1.6, { type: 'sine', gain: 0.08, attack: 0.12 });
    });
    // Fanfare resolution (C major royal swell)
    [261.63, 329.63, 392.0, 523.25, 659.25].forEach((f) => {
      playTone(b, f, 1.25, 3.0, { type: 'sawtooth', gain: 0.065, filterFreq: 1350, attack: 0.22 });
      playTone(b, f, 1.25, 3.2, { type: 'sine', gain: 0.09, attack: 0.2 });
    });
    // Diamond ring sparkle chimes
    [1046.5, 1318.51, 1567.98, 2093.0, 2637.02, 2093.0, 3135.96].forEach((f, idx) => {
      playTone(b, f, 0.9 + idx * 0.24, 1.4, { type: 'sine', gain: 0.11, attack: 0.015 });
    });
    return;
  }

  if (id.includes('lion') || id.includes('thunder')) {
    // Thunder Lion: crackling lightning strike + deep cinematic rumble + heroic brass roar
    // Lightning crack + rolling thunder
    playNoiseSweep(b, 0.02, 0.45, { startFreq: 4200, endFreq: 420, filterType: 'bandpass', q: 1.4, gain: 0.24 });
    playNoiseSweep(b, 0.22, 2.4, { startFreq: 480, endFreq: 70, filterType: 'lowpass', q: 1.0, gain: 0.24 });
    // Deep sub-bass roar sweep
    playTone(b, 130, 0.15, 2.1, { type: 'sawtooth', endFreq: 48, gain: 0.19, filterFreq: 420, attack: 0.12 });
    playTone(b, 98, 0.25, 2.2, { type: 'sawtooth', endFreq: 42, gain: 0.15, filterFreq: 360, attack: 0.16, detune: -14 });
    // Secondary thunder strike + heroic brass fifths
    playNoiseSweep(b, 1.75, 1.6, { startFreq: 2600, endFreq: 110, filterType: 'lowpass', q: 1.1, gain: 0.18 });
    [146.83, 220.0, 293.66, 440.0].forEach((f) => {
      playTone(b, f, 1.45, 2.8, { type: 'sawtooth', gain: 0.075, filterFreq: 980, attack: 0.25 });
    });
    return;
  }

  if (id.includes('cobra') || id.includes('emerald')) {
    // Emerald Cobra: mystical Phrygian swell + serpent hiss whoosh + epic golden-emerald gong
    // Serpent hiss swoosh
    playNoiseSweep(b, 0.05, 1.45, { startFreq: 2400, endFreq: 5400, filterType: 'bandpass', q: 4.5, gain: 0.14 });
    // Deep mystical drone (D minor / Phrygian)
    playTone(b, 73.42, 0.05, 4.2, { type: 'sine', gain: 0.17, attack: 0.35 });
    playTone(b, 146.83, 0.1, 4.0, { type: 'triangle', gain: 0.1, filterFreq: 900, attack: 0.35 });
    // Exotic cobra melody (D - Eb - F# - G - A - Bb - A - F#)
    const melody = [587.33, 622.25, 739.99, 783.99, 880.0, 932.33, 880.0, 739.99, 587.33];
    melody.forEach((f, idx) => {
      playTone(b, f, 0.35 + idx * 0.32, 0.55, { type: 'triangle', gain: 0.12, filterFreq: 2400, attack: 0.04 });
      playTone(b, f * 2, 0.38 + idx * 0.32, 0.35, { type: 'sine', gain: 0.04, attack: 0.02 });
    });
    // Resonant emerald impact gong
    playTone(b, 110, 1.6, 2.8, { type: 'sine', endFreq: 98, gain: 0.2, attack: 0.015 });
    playTone(b, 277.18, 1.62, 2.2, { type: 'triangle', gain: 0.08, attack: 0.02 });
    playNoiseSweep(b, 1.58, 0.9, { startFreq: 1800, endFreq: 350, filterType: 'lowpass', q: 1.5, gain: 0.16 });
    return;
  }

  // Default premium sparkle chime
  [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, idx) => {
    playTone(b, f, idx * 0.15, 1.2, { type: 'sine', gain: 0.13, attack: 0.02 });
  });
}

/**
 * Plays a synchronized bespoke soundtrack for the given gift ID.
 * Returns a handle whose `stop()` fades out smoothly and frees all audio nodes.
 */
export function playGiftSound(giftId: string, options: GiftSoundOptions = {}): GiftSoundHandle {
  const noopHandle: GiftSoundHandle = {
    stop: () => {},
    setVolume: () => {},
  };

  const ctx = ensureAudioContext();
  if (!ctx) return noopHandle;

  const initialVol = Math.max(0, Math.min(1, typeof options.volume === 'number' ? options.volume : 0.85));
  if (initialVol <= 0) return noopHandle;

  const duration = Math.max(2.5, Math.min(12, options.durationSec ?? 5.5));
  const voiceSafeMix = Boolean(options.voiceSafeMix);
  const gainScale = voiceSafeMix ? 0.24 : 0.48;
  let stopped = false;

  const master = ctx.createGain();
  const now = ctx.currentTime;
  const scaledGain = initialVol * gainScale;
  master.gain.setValueAtTime(0.0001, now);
  master.gain.linearRampToValueAtTime(scaledGain, now + 0.08);

  const outputNodes: AudioNode[] = [master];
  let tailNode: AudioNode = master;

  // In live voice rooms, gently roll off sub-bass (<160Hz) and apply a soft peak limiter
  // so hardware Acoustic Echo Cancellation (AEC) & AGC never suppress or mute human voices!
  if (voiceSafeMix) {
    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.setValueAtTime(160, now);
    highpass.Q.setValueAtTime(0.7, now);
    tailNode.connect(highpass);
    tailNode = highpass;
    outputNodes.push(highpass);
  }

  if (typeof ctx.createDynamicsCompressor === 'function') {
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.setValueAtTime(voiceSafeMix ? -22 : -14, now);
    limiter.knee.setValueAtTime(18, now);
    limiter.ratio.setValueAtTime(6, now);
    limiter.attack.setValueAtTime(0.005, now);
    limiter.release.setValueAtTime(0.15, now);
    tailNode.connect(limiter);
    tailNode = limiter;
    outputNodes.push(limiter);
  }

  tailNode.connect(ctx.destination);

  const builder: SoundBuilderCtx = {
    ctx,
    master,
    now,
    duration,
    nodes: outputNodes,
    sources: [],
  };

  // Attempt immediate resume if browser had suspended the context
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  try {
    scheduleGiftScore(giftId, builder);
  } catch {
    // Graceful no-op on restricted WebViews
  }

  const autoCleanupTimer = window.setTimeout(() => {
    stop();
  }, Math.ceil((duration + 0.6) * 1000));

  const stop = () => {
    if (stopped) return;
    stopped = true;
    window.clearTimeout(autoCleanupTimer);

    try {
      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), t);
      master.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);

      window.setTimeout(() => {
        builder.sources.forEach((src) => {
          try {
            src.stop();
          } catch {
            // already stopped
          }
          try {
            src.disconnect();
          } catch {
            // ignore
          }
        });
        builder.nodes.forEach((n) => {
          try {
            n.disconnect();
          } catch {
            // ignore
          }
        });
      }, 170);
    } catch {
      // ignore teardown error
    }
  };

  const setVolume = (nextVol: number) => {
    if (stopped) return;
    const clamped = Math.max(0, Math.min(1, nextVol));
    try {
      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setTargetAtTime(Math.max(0.0001, clamped * gainScale), t, 0.04);
    } catch {
      // ignore
    }
  };

  return { stop, setVolume };
}
