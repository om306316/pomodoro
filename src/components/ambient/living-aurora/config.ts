/** Scene, palette and quality configuration for the living aurora background. */

export type AuroraScene = "dashboard" | "timer" | "focus";
export type Rgb = [number, number, number];

export interface SceneParams {
  /** Overall brightness of aurora light. */
  intensity: number;
  /** How far down the screen the curtains reach. */
  spread: number;
  /** Animation speed multiplier. */
  speed: number;
  /** Fraction (0–1) of the particle budget that is visible. */
  particles: number;
  /** Volumetric ray strength. */
  rays: number;
  /** Broad wave of light across the middle of the screen. */
  veil: number;
  /** Cursor halo strength. */
  halo: number;
}

const scene = (
  intensity: number,
  spread: number,
  speed: number,
  particles: number,
  rays: number,
  veil: number,
  halo: number,
): SceneParams => ({ intensity, spread, speed, particles, rays, veil, halo });

/** Dashboard is calm, the timer more present, focus mode richest. */
export const DARK_SCENES: Record<AuroraScene, SceneParams> = {
  //                 intensity spread speed particles rays  veil  halo
  dashboard: scene(0.6, 0.55, 0.7, 0.35, 0.35, 0.18, 0.12),
  timer: scene(0.85, 0.95, 1, 0.7, 0.6, 0.5, 0.16),
  focus: scene(1.05, 1.3, 1.15, 1, 0.85, 0.85, 0.18),
};

export const LIGHT_SCENES: Record<AuroraScene, SceneParams> = {
  dashboard: scene(0.42, 0.55, 0.7, 0.25, 0.25, 0.2, 0.18),
  timer: scene(0.6, 0.95, 1, 0.45, 0.4, 0.45, 0.22),
  focus: scene(0.7, 1.3, 1.15, 0.65, 0.5, 0.6, 0.25),
};

export interface Palette {
  /** Bottom and top of the base gradient. */
  base0: Rgb;
  base1: Rgb;
  violet: Rgb;
  blue: Rgb;
  cyan: Rgb;
  pink: Rgb;
  /** Near and far particle colors. */
  particleNear: Rgb;
  particleFar: Rgb;
  halo: Rgb;
  /** 0 = dark, 1 = light (blends the two shading models). */
  light: number;
}

export const hex = (value: string): Rgb => {
  const n = Number.parseInt(value.replace("#", ""), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

export const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

const WHITE: Rgb = [1, 1, 1];

/**
 * Midnight navy with violet (from the accent), electric blue and occasional
 * cyan. Light mode uses lavender, pale blue and a hint of pink on off-white.
 */
export function buildPalette(accent: Rgb, secondary: Rgb, light: boolean): Palette {
  if (light) {
    return {
      base0: hex("#eef0f8"),
      base1: hex("#f8f7fc"),
      violet: mixRgb(accent, WHITE, 0.5),
      blue: mixRgb(secondary, WHITE, 0.6),
      cyan: hex("#a8ecf7"),
      pink: hex("#f6c3dc"),
      particleNear: mixRgb(accent, WHITE, 0.25),
      particleFar: mixRgb(secondary, WHITE, 0.45),
      halo: mixRgb(accent, WHITE, 0.65),
      light: 1,
    };
  }
  return {
    base0: hex("#06080f"),
    base1: hex("#0b1020"),
    violet: accent,
    blue: secondary,
    cyan: hex("#2fd2ea"),
    pink: hex("#f08fc0"),
    particleNear: mixRgb(accent, WHITE, 0.55),
    particleFar: mixRgb(secondary, WHITE, 0.35),
    halo: mixRgb(accent, secondary, 0.35),
    light: 0,
  };
}

export type QualityTier = "low" | "medium" | "high";

export interface Quality {
  /** Aurora pass resolution relative to CSS pixels. */
  auroraScale: number;
  auroraMaxWidth: number;
  /** Composite/particle canvas device-pixel-ratio cap. */
  dprCap: number;
  particles: number;
  fps: number;
}

export const QUALITY: Record<QualityTier, Quality> = {
  low: { auroraScale: 0.28, auroraMaxWidth: 560, dprCap: 1, particles: 45, fps: 24 },
  medium: { auroraScale: 0.36, auroraMaxWidth: 820, dprCap: 1, particles: 90, fps: 30 },
  high: { auroraScale: 0.45, auroraMaxWidth: 1100, dprCap: 1.5, particles: 140, fps: 30 },
};

export const LOWER_TIER: Record<QualityTier, QualityTier | null> = {
  high: "medium",
  medium: "low",
  low: null,
};

/** Initial tier from device hints; the renderer lowers it further if frames run long. */
export function pickQualityTier(): QualityTier {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const cores = nav.hardwareConcurrency ?? 4;
  const memory = nav.deviceMemory ?? 8;
  const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
  const pixels =
    window.innerWidth *
    window.innerHeight *
    Math.min(window.devicePixelRatio || 1, 2) ** 2;
  if (coarse || cores <= 4 || memory <= 4) return "low";
  if (pixels > 5_000_000) return "medium";
  return "high";
}

export function sceneForPath(pathname: string): AuroraScene {
  if (pathname.startsWith("/focus")) return "focus";
  if (pathname === "/" || pathname.startsWith("/timer")) return "timer";
  return "dashboard";
}

export type BackgroundMode = "animated" | "still" | "static";

/**
 * animated — WebGL loop (full motion, hardware GPU, setting on)
 * still    — one WebGL frame (reduced motion or software rendering)
 * static   — CSS gradients only (setting off, motion off, no WebGL, init failure)
 */
export function resolveBackgroundMode(input: {
  enabled: boolean;
  motion: "full" | "reduced" | "off";
  webgl: "hardware" | "software" | "none";
  failed: boolean;
}): BackgroundMode {
  const { enabled, motion, webgl, failed } = input;
  if (failed || !enabled || motion === "off" || webgl === "none") return "static";
  return motion === "full" && webgl === "hardware" ? "animated" : "still";
}
