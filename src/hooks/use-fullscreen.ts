"use client";

import { useCallback, useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  document.addEventListener("fullscreenchange", onChange);
  return () => document.removeEventListener("fullscreenchange", onChange);
}
const subscribeToNothing = () => () => {};

const isActive = () => Boolean(document.fullscreenElement);
// iPhone Safari (and embedded frames without permission) report false here.
const isSupported = () =>
  document.fullscreenEnabled === true &&
  typeof document.documentElement.requestFullscreen === "function";

export function exitFullscreen(): Promise<void> {
  return document.fullscreenElement ? document.exitFullscreen() : Promise.resolve();
}

/**
 * Fire-and-forget fullscreen request. Call it synchronously inside a click so
 * the user gesture counts; a denial (or an unsupported browser) is ignored.
 */
export function enterFullscreen(): void {
  if (!isSupported() || document.fullscreenElement) return;
  document.documentElement.requestFullscreen({ navigationUI: "hide" }).catch(() => {});
}

/** Browser fullscreen (like F11) for the whole page, kept in sync with Esc and F11-style exits. */
export function useFullscreen() {
  const active = useSyncExternalStore(subscribe, isActive, () => false);
  const supported = useSyncExternalStore(subscribeToNothing, isSupported, () => false);

  const toggle = useCallback(
    (): Promise<void> =>
      document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen({ navigationUI: "hide" }),
    [],
  );

  return { active, supported, toggle };
}
