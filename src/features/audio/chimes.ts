/**
 * Mellow completion sounds synthesized with the Web Audio API (D-012): no
 * audio files, no network. Browsers start an AudioContext suspended until a
 * user gesture, so `unlockAudio()` is called from the first pointer/key event.
 */
import type { AmbientKind, SoundId } from "@/features/settings/types";

type WindowWithWebkit = Window & { webkitAudioContext?: typeof AudioContext };

let context: AudioContext | null = null;
let impulse: AudioBuffer | null = null;

export function audioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!context) {
    const Ctor = window.AudioContext ?? (window as WindowWithWebkit).webkitAudioContext;
    if (!Ctor) return null;
    context = new Ctor();
  }
  return context;
}

/** Resumes the shared context; call from a user gesture. Returns true when audible. */
export function unlockAudio(): boolean {
  const ctx = audioContext();
  if (!ctx) return false;
  if (ctx.state === "suspended") void ctx.resume().catch(() => {});
  return ctx.state === "running";
}

/** A short, soft room so the tones bloom instead of clicking off (one node per sound). */
function roomReverb(ctx: AudioContext): ConvolverNode {
  if (!impulse || impulse.sampleRate !== ctx.sampleRate) {
    const length = Math.floor(ctx.sampleRate * 2.2);
    impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = impulse.getChannelData(channel);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3.2;
      }
    }
  }
  const node = ctx.createConvolver();
  node.buffer = impulse;
  return node;
}

interface Partial {
  ratio: number;
  gain: number;
  decay: number;
  detune?: number;
}

/** One struck note made of sine partials with soft attacks and exponential decays. */
function strike(
  ctx: AudioContext,
  out: AudioNode,
  at: number,
  frequency: number,
  partials: Partial[],
  level: number,
) {
  for (const p of partials) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = frequency * p.ratio;
    if (p.detune) osc.detune.value = p.detune;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, level * p.gain), at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + p.decay);
    osc.connect(gain).connect(out);
    osc.start(at);
    osc.stop(at + p.decay + 0.05);
  }
}

type Voice = (ctx: AudioContext, out: AudioNode, at: number) => void;

const VOICES: Record<Exclude<SoundId, "custom">, Voice> = {
  /** Two-note glassy chime (default for focus completion). */
  chime: (ctx, out, at) => {
    const partials: Partial[] = [
      { ratio: 1, gain: 1, decay: 2.6 },
      { ratio: 2.01, gain: 0.22, decay: 1.4 },
      { ratio: 3.02, gain: 0.06, decay: 0.8 },
    ];
    strike(ctx, out, at, 659.25, partials, 0.32);
    strike(ctx, out, at + 0.2, 987.77, partials, 0.26);
  },
  /** Singing bowl: inharmonic partials with a slow beat. */
  bowl: (ctx, out, at) => {
    strike(
      ctx,
      out,
      at,
      293.66,
      [
        { ratio: 1, gain: 1, decay: 5.5 },
        { ratio: 1, gain: 0.6, decay: 5, detune: 6 },
        { ratio: 2.71, gain: 0.35, decay: 3.6 },
        { ratio: 5.15, gain: 0.12, decay: 2 },
      ],
      0.3,
    );
  },
  /** Rising three-note marimba (default for break completion). */
  marimba: (ctx, out, at) => {
    const partials: Partial[] = [
      { ratio: 1, gain: 1, decay: 1.1 },
      { ratio: 3.98, gain: 0.18, decay: 0.35 },
    ];
    strike(ctx, out, at, 523.25, partials, 0.34);
    strike(ctx, out, at + 0.13, 659.25, partials, 0.3);
    strike(ctx, out, at + 0.26, 783.99, partials, 0.3);
  },
  /** Soft bells, a fifth apart. */
  bells: (ctx, out, at) => {
    const partials: Partial[] = [
      { ratio: 1, gain: 1, decay: 3.2 },
      { ratio: 2, gain: 0.3, decay: 2.2 },
      { ratio: 3.01, gain: 0.14, decay: 1.4 },
      { ratio: 4.2, gain: 0.06, decay: 0.9 },
    ];
    strike(ctx, out, at, 880, partials, 0.22);
    strike(ctx, out, at + 0.32, 1318.5, partials, 0.16);
  },
};

/**
 * Plays a completion sound at `volume` (0–1). Custom audio is a small,
 * validated data URL stored in the user's sound settings.
 */
export function playSound(
  id: SoundId,
  volume: number,
  customSoundDataUrl: string | null = null,
): boolean {
  const ctx = audioContext();
  if (!ctx || volume <= 0) return false;
  if (ctx.state === "suspended") void ctx.resume().catch(() => {});
  if (id === "custom" && customSoundDataUrl) {
    const encoded = customSoundDataUrl.split(",")[1];
    if (!encoded) return false;
    try {
      const binary = atob(encoded);
      const bytes = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index++)
        bytes[index] = binary.charCodeAt(index);
      const data = bytes.buffer;
      const resumed = ctx.state === "suspended" ? ctx.resume() : Promise.resolve();
      void resumed
        .then(() => ctx.decodeAudioData(data))
        .then((buffer) => {
          if (ctx.state !== "running") return;
          const source = ctx.createBufferSource();
          const gain = ctx.createGain();
          gain.gain.value = Math.min(1, Math.max(0, volume)) * 0.9;
          source.buffer = buffer;
          source.connect(gain).connect(ctx.destination);
          source.onended = () => {
            source.disconnect();
            gain.disconnect();
          };
          source.start();
        })
        .catch((error: unknown) =>
          console.warn("FocusFlow: couldn't play the custom sound", error),
        );
      return true;
    } catch (error) {
      console.warn("FocusFlow: couldn't read the custom sound", error);
      return false;
    }
  }
  const master = ctx.createGain();
  master.gain.value = Math.min(1, Math.max(0, volume)) * 0.9;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 5200;
  const wet = ctx.createGain();
  wet.gain.value = 0.28;
  filter.connect(master);
  filter.connect(roomReverb(ctx)).connect(wet).connect(master);
  master.connect(ctx.destination);
  const voice = VOICES[id === "custom" ? "chime" : id];
  voice(ctx, filter, ctx.currentTime + 0.03);
  return ctx.state === "running";
}

const AMBIENT_PROFILE: Record<
  AmbientKind,
  { filter: BiquadFilterType; frequency: number; q: number; lfoHz: number; depth: number }
> = {
  rain: { filter: "bandpass", frequency: 1500, q: 0.65, lfoHz: 0.08, depth: 260 },
  fireplace: { filter: "lowpass", frequency: 1100, q: 0.45, lfoHz: 0.22, depth: 0.08 },
  forest: { filter: "lowpass", frequency: 3200, q: 0.35, lfoHz: 0.035, depth: 180 },
  white: { filter: "lowpass", frequency: 8000, q: 0.15, lfoHz: 0, depth: 0 },
  ocean: { filter: "lowpass", frequency: 650, q: 0.55, lfoHz: 0.075, depth: 0.16 },
};

/** Starts a quiet procedural soundscape and returns an idempotent cleanup. */
export function startAmbient(kind: AmbientKind, volume: number): () => void {
  const ctx = audioContext();
  if (!ctx || volume <= 0) return () => {};
  const profile = AMBIENT_PROFILE[kind];
  const sources: (AudioBufferSourceNode | OscillatorNode)[] = [];
  const nodes: AudioNode[] = [];
  let cancelled = false;
  let chirpTimer: number | null = null;

  const start = () => {
    if (cancelled || ctx.state !== "running") return;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 12, ctx.sampleRate);
    const noise = buffer.getChannelData(0);
    let brown = 0;
    const fadeSamples = Math.floor(ctx.sampleRate * 0.06);
    for (let index = 0; index < noise.length; index++) {
      const white = Math.random() * 2 - 1;
      brown = (brown + 0.02 * white) / 1.02;
      const edgeFade = Math.min(
        1,
        index / fadeSamples,
        (noise.length - index - 1) / fadeSamples,
      );
      noise[index] = (kind === "white" ? white * 0.35 : brown * 3.2) * edgeFade;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = profile.filter;
    filter.frequency.value = profile.frequency;
    filter.Q.value = profile.q;
    const ambientGain = ctx.createGain();
    ambientGain.gain.value = 0.5;
    const master = ctx.createGain();
    master.gain.value = Math.min(1, Math.max(0, volume)) * 0.6;
    source.connect(filter).connect(ambientGain).connect(master).connect(ctx.destination);
    source.start();
    sources.push(source);
    nodes.push(filter, ambientGain, master);

    if (profile.lfoHz > 0) {
      const lfo = ctx.createOscillator();
      const modulator = ctx.createGain();
      lfo.frequency.value = profile.lfoHz;
      modulator.gain.value = profile.depth;
      lfo.connect(modulator);
      if (kind === "fireplace" || kind === "ocean") {
        ambientGain.gain.value = kind === "ocean" ? 0.48 : 0.52;
        modulator.connect(ambientGain.gain);
      } else {
        modulator.connect(filter.frequency);
      }
      lfo.start();
      sources.push(lfo);
      nodes.push(lfo, modulator);
    }

    if (kind === "forest") {
      const chirp = () => {
        if (cancelled || ctx.state !== "running") return;
        const at = ctx.currentTime + 0.04;
        const frequency = 1450 + Math.random() * 850;
        const oscillator = ctx.createOscillator();
        const envelope = ctx.createGain();
        oscillator.type = "sine";
        oscillator.frequency.setValueAtTime(frequency, at);
        oscillator.frequency.exponentialRampToValueAtTime(frequency * 1.28, at + 0.08);
        oscillator.frequency.exponentialRampToValueAtTime(frequency * 0.78, at + 0.24);
        envelope.gain.setValueAtTime(0.0001, at);
        envelope.gain.exponentialRampToValueAtTime(0.025, at + 0.025);
        envelope.gain.exponentialRampToValueAtTime(0.0001, at + 0.25);
        oscillator.connect(envelope).connect(master);
        oscillator.onended = () => {
          oscillator.disconnect();
          envelope.disconnect();
        };
        oscillator.start(at);
        oscillator.stop(at + 0.28);
        sources.push(oscillator);
        nodes.push(oscillator, envelope);
        chirpTimer = window.setTimeout(chirp, 8_000 + Math.random() * 8_000);
      };
      chirpTimer = window.setTimeout(chirp, 4_000 + Math.random() * 5_000);
    }
  };

  void (ctx.state === "suspended" ? ctx.resume() : Promise.resolve())
    .then(start)
    .catch((error: unknown) => {
      if (!cancelled) console.warn("FocusFlow: couldn't start ambient audio", error);
    });

  return () => {
    if (cancelled) return;
    cancelled = true;
    if (chirpTimer !== null) window.clearTimeout(chirpTimer);
    for (const source of sources) {
      try {
        source.stop();
      } catch {
        // A source can finish between cleanup and stop.
      }
    }
    for (const node of nodes) node.disconnect();
  };
}
