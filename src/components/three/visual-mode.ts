"use client";

import { useSyncExternalStore } from "react";
import { useAppearance, useEffectiveMotion } from "@/features/settings/appearance-store";
import type { HourglassMode, MotionLevel } from "@/features/settings/types";
import {
  detectWebGL,
  isGpuDegraded,
  subscribeGpuDegraded,
  type WebGLInfo,
} from "@/lib/webgl";

/** How the signature visuals (hourglass, focus scene) are rendered. */
export type VisualMode = "3d" | "2d" | "none";

/**
 * Combines the user's "3D effects" preference with device capability.
 * Auto only uses real-time 3D on hardware-accelerated WebGL that has not been
 * downgraded for low frame rates; "3D" forces it whenever WebGL exists.
 */
export function resolveVisualMode(
  preference: HourglassMode,
  webgl: WebGLInfo,
  motion: MotionLevel,
  degraded: boolean,
): VisualMode {
  if (preference === "off") return "none";
  if (preference === "2d" || webgl.tier === "none") return "2d";
  if (preference === "3d") return "3d";
  if (webgl.tier === "software" || degraded || motion === "off") return "2d";
  return "3d";
}

const noopSubscribe = () => () => {};

/** WebGL capabilities; null during prerender and hydration. */
export function useWebGLInfo(): WebGLInfo | null {
  return useSyncExternalStore(noopSubscribe, detectWebGL, () => null);
}

export function useGpuDegraded(): boolean {
  return useSyncExternalStore(subscribeGpuDegraded, isGpuDegraded, () => false);
}

/** Effective visual mode; null until the client has detected capabilities. */
export function useVisualMode(): VisualMode | null {
  const { hourglass } = useAppearance();
  const motion = useEffectiveMotion();
  const webgl = useWebGLInfo();
  const degraded = useGpuDegraded();
  if (!webgl) return null;
  return resolveVisualMode(hourglass, webgl, motion, degraded);
}
