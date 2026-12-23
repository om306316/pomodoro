import { DEFAULT_SETTINGS, normalizeSettings } from "./defaults";
import type { AppearanceSettings, MotionLevel } from "./types";

/**
 * Appearance is mirrored to localStorage so it can be applied before the first
 * paint (see APPEARANCE_BOOT_SCRIPT) and on the signed-out landing page.
 */
export const APPEARANCE_STORAGE_KEY = "ff:appearance";
export const THEME_STORAGE_KEY = "ff:theme";

export function readLocalAppearance(): AppearanceSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS.appearance;
  try {
    const raw = window.localStorage.getItem(APPEARANCE_STORAGE_KEY);
    return normalizeSettings({ appearance: raw ? JSON.parse(raw) : {} }).appearance;
  } catch {
    return DEFAULT_SETTINGS.appearance;
  }
}

export function writeLocalAppearance(appearance: AppearanceSettings) {
  try {
    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(appearance));
  } catch {
    // Storage can be unavailable (private mode, quota); appearance still applies in memory.
  }
}

/** Effective animation level after applying the reduced-motion policy. */
export function resolveMotion(
  appearance: Pick<AppearanceSettings, "motion" | "reducedMotion">,
  osPrefersReduced: boolean,
): MotionLevel {
  if (appearance.motion === "off") return "off";
  if (appearance.reducedMotion === "always") return "reduced";
  if (appearance.reducedMotion === "system" && osPrefersReduced) return "reduced";
  return appearance.motion;
}

export function osPrefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true
  );
}

export function applyAppearanceToDocument(appearance: AppearanceSettings) {
  const root = document.documentElement;
  if (appearance.accent === "violet") root.removeAttribute("data-accent");
  else root.setAttribute("data-accent", appearance.accent);
  root.setAttribute("data-motion", resolveMotion(appearance, osPrefersReducedMotion()));
}

/**
 * Runs synchronously in <head> before first paint. Kept dependency-free and
 * defensive: any failure leaves the defaults (violet, OS motion preference).
 */
export const APPEARANCE_BOOT_SCRIPT = `(function(){try{var d=document.documentElement;var a=JSON.parse(localStorage.getItem(${JSON.stringify(
  APPEARANCE_STORAGE_KEY,
)})||"{}");var accents=["blue","emerald","rose","amber","cyan"];if(accents.indexOf(a.accent)>-1)d.setAttribute("data-accent",a.accent);var m=a.motion==="off"||a.motion==="reduced"?a.motion:"full";var os=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;if(m!=="off"&&(a.reducedMotion==="always"||(a.reducedMotion!=="never"&&os)))m="reduced";d.setAttribute("data-motion",m);}catch(e){}})();`;
