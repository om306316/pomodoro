/**
 * Mellow completion sounds synthesized with the Web Audio API (D-012): no
 * audio files, no network. Browsers start an AudioContext suspended until a
 * user gesture, so `unlockAudio()` is called from the first pointer/key event.
 */
import type { SoundId } from "@/features/settings/types";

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
 * Plays a completion sound at `volume` (0–1). "custom" files arrive with the
 * sound settings in Phase 8; until then it uses the chime.
 */
export function playSound(id: SoundId, volume: number): boolean {
  const ctx = audioContext();
  if (!ctx || volume <= 0) return false;
  if (ctx.state === "suspended") void ctx.resume().catch(() => {});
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
