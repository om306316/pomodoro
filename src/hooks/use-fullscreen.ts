"use client";

import { useCallback, useSyncExternalStore } from "react";
import { androidRequest, isAndroid } from "@/lib/android";

function subscribe(onChange: () => void) {
  document.addEventListener("fullscreenchange", onChange);
  return () => document.removeEventListener("fullscreenchange", onChange);
}
const subscribeToNothing = () => () => {};

let androidFullscreen = false;
async function setAndroidFullscreen(active: boolean) {
  await androidRequest({ action: "fullscreen", active });
  androidFullscreen = active;
  document.dispatchEvent(new Event("fullscreenchange"));
}

const isActive = () =>
  isAndroid ? androidFullscreen : Boolean(document.fullscreenElement);
// iPhone Safari (and embedded frames without permission) report false here.
const isSupported = () =>
  isAndroid ||
  (document.fullscreenEnabled === true &&
    typeof document.documentElement.requestFullscreen === "function");

export function exitFullscreen(): Promise<void> {
  if (isAndroid) return setAndroidFullscreen(false);
  return document.fullscreenElement ? document.exitFullscreen() : Promise.resolve();
}

function requestFullscreen(): Promise<void> {
  return isAndroid
    ? setAndroidFullscreen(true)
    : document.documentElement.requestFullscreen({ navigationUI: "hide" });
}

/**
 * Fire-and-forget fullscreen request. Call it synchronously inside a click so
 * the user gesture counts; a denial (or an unsupported browser) is ignored.
 */
export function enterFullscreen(): void {
  if (!isSupported() || isActive()) return;
  requestFullscreen().catch(() => {});
}

/** Browser fullscreen (like F11) for the whole page, kept in sync with Esc and F11-style exits. */
export function useFullscreen() {
  const active = useSyncExternalStore(subscribe, isActive, () => false);
  const supported = useSyncExternalStore(subscribeToNothing, isSupported, () => false);

  const toggle = useCallback(
    (): Promise<void> => (isActive() ? exitFullscreen() : requestFullscreen()),
    [],
  );

  return { active, supported, toggle };
}
