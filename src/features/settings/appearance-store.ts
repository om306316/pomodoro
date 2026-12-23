"use client";

import { useSyncExternalStore } from "react";
import { DEFAULT_SETTINGS } from "./defaults";
import {
  APPEARANCE_STORAGE_KEY,
  applyAppearanceToDocument,
  osPrefersReducedMotion,
  readLocalAppearance,
  resolveMotion,
  writeLocalAppearance,
} from "./appearance";
import type { AppearanceSettings, MotionLevel } from "./types";

type Listener = () => void;
type PersistHandler = (next: AppearanceSettings) => void;

let current: AppearanceSettings | null = null;
let osReduced = typeof window !== "undefined" ? osPrefersReducedMotion() : false;
const listeners = new Set<Listener>();
let persistHandler: PersistHandler | null = null;

function emit() {
  for (const listener of listeners) listener();
}

function getSnapshot(): AppearanceSettings {
  if (!current) current = readLocalAppearance();
  return current;
}

function getServerSnapshot(): AppearanceSettings {
  return DEFAULT_SETTINGS.appearance;
}

function subscribe(listener: Listener) {
  listeners.add(listener);
  if (listeners.size === 1) {
    osReduced = osPrefersReducedMotion();
    window.addEventListener("storage", onStorage);
    mediaQuery()?.addEventListener("change", onMediaChange);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      window.removeEventListener("storage", onStorage);
      mediaQuery()?.removeEventListener("change", onMediaChange);
    }
  };
}

const mediaQuery = () =>
  typeof window !== "undefined" && window.matchMedia
    ? window.matchMedia("(prefers-reduced-motion: reduce)")
    : null;

function onStorage(event: StorageEvent) {
  if (event.key !== APPEARANCE_STORAGE_KEY) return;
  current = readLocalAppearance();
  applyAppearanceToDocument(current);
  emit();
}

function onMediaChange() {
  osReduced = osPrefersReducedMotion();
  applyAppearanceToDocument(getSnapshot());
  emit();
}

/** Applies appearance locally without persisting it remotely (e.g. data from Firestore). */
export function replaceAppearance(next: AppearanceSettings) {
  const prev = getSnapshot();
  if (JSON.stringify(prev) === JSON.stringify(next)) return;
  current = next;
  writeLocalAppearance(next);
  applyAppearanceToDocument(next);
  emit();
}

/** Updates appearance from a user action; persisted remotely when signed in. */
export function updateAppearance(patch: Partial<AppearanceSettings>) {
  const next = { ...getSnapshot(), ...patch };
  replaceAppearance(next);
  persistHandler?.(next);
}

/** The signed-in settings layer registers itself to persist appearance changes. */
export function setAppearancePersistHandler(handler: PersistHandler | null) {
  persistHandler = handler;
}

export function useAppearance(): AppearanceSettings {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

const motionSnapshot = () => resolveMotion(getSnapshot(), osReduced);
const motionServerSnapshot = (): MotionLevel => "full";

/** Effective motion level: user setting combined with the OS preference. */
export function useEffectiveMotion(): MotionLevel {
  return useSyncExternalStore(subscribe, motionSnapshot, motionServerSnapshot);
}
