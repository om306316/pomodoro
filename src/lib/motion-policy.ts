/**
 * Reads the effective motion policy from <html data-motion> (set before first
 * paint by the appearance boot script). For non-React animation loops.
 */
export function reducedMotionNow(): boolean {
  if (typeof document === "undefined") return false;
  const level = document.documentElement.dataset.motion;
  if (level) return level !== "full";
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}
