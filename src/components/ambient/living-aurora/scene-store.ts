"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { AuroraScene } from "./config";

/**
 * Screens that are not their own route (e.g. a full-screen focus overlay) can
 * request a background scene while mounted. The most recent request wins.
 */
const requests: { id: symbol; scene: AuroraScene }[] = [];
const listeners = new Set<() => void>();

const current = () => requests.at(-1)?.scene ?? null;

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const emit = () => listeners.forEach((listener) => listener());

export function useAuroraSceneOverride(): AuroraScene | null {
  return useSyncExternalStore(subscribe, current, () => null);
}

export function useAuroraScene(scene: AuroraScene, active = true) {
  useEffect(() => {
    if (!active) return;
    const id = Symbol(scene);
    requests.push({ id, scene });
    emit();
    return () => {
      const index = requests.findIndex((request) => request.id === id);
      if (index >= 0) requests.splice(index, 1);
      emit();
    };
  }, [scene, active]);
}
