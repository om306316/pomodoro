import { useSyncExternalStore } from "react";
import type { TimerPhase, TimerStatus } from "@/features/timer/engine";

export const isAndroid = process.env.NEXT_PUBLIC_ANDROID === "true";
export const OPEN_TIMER_EVENT = "focusflow:open-timer";
export const TIMER_CHANGED_EVENT = "focusflow:timer-changed";

type Request =
  | { action: "signIn" | "signOut" | "clearTimer" | "notificationSettings" }
  | { action: "permission" | "requestPermission"; running?: boolean }
  | { action: "timerActions"; key: string }
  | {
      action: "timer";
      key: string;
      segment: number;
      categoryNames?: string[];
      phase: TimerPhase | "custom";
      status: TimerStatus;
      timeMs: number;
      alerts?: boolean;
    }
  | { action: "systemBars"; light: boolean }
  | { action: "fullscreen"; active: boolean }
  | { action: "save"; filename: string; content: string }
  | { action: "notify"; title: string; body?: string; tag?: string };

interface AndroidPort {
  postMessage(message: string): void;
  onmessage: ((event: MessageEvent<string>) => void) | null;
}

declare global {
  interface Window {
    FocusFlowAndroid?: AndroidPort;
  }
}

export class AndroidError extends Error {}

type Insets = Record<"top" | "right" | "bottom" | "left", number>;
type Response =
  | { id: number; value: string; error?: string }
  | { insets: Insets }
  | { timerChanged: true }
  | { openTimer: true };

let safeArea: Insets | undefined;
const listeners = new Set<() => void>();

function applyInsets(pixels: Insets) {
  // Android supplies physical pixels. Replace (never add to) WebView's env() insets.
  const edges = { ...pixels };
  for (const side of ["top", "right", "bottom", "left"] as const) {
    edges[side] = Math.ceil(pixels[side] / window.devicePixelRatio);
    document.documentElement.style.setProperty(`--safe-${side}`, `${edges[side]}px`);
  }
  safeArea = edges;
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => listeners.delete(notify);
}

/** Portaled menus need numeric collision bounds, unlike the CSS layout. */
export function useAndroidInsets() {
  return useSyncExternalStore(
    subscribe,
    () => safeArea,
    () => undefined,
  );
}

let nextId = 0;
const pending = new Map<number, (value: string, error?: string) => void>();

export function androidRequest(request: Request): Promise<string> {
  return new Promise((resolve, reject) => {
    const port = isAndroid && window.FocusFlowAndroid;
    if (!port)
      throw new AndroidError("Update Android System WebView and restart FocusFlow.");

    const id = ++nextId;
    port.onmessage = (event) => {
      const response: Response = JSON.parse(event.data);
      if ("timerChanged" in response) {
        window.dispatchEvent(new Event(TIMER_CHANGED_EVENT));
        return;
      }
      if ("openTimer" in response) {
        window.dispatchEvent(new Event(OPEN_TIMER_EVENT));
        return;
      }
      if ("insets" in response) {
        applyInsets(response.insets);
        return;
      }
      pending.get(response.id)?.(response.value, response.error);
    };
    const timeout = window.setTimeout(() => {
      pending.delete(id);
      reject(new AndroidError("The Android request timed out. Please try again."));
    }, 300_000);
    pending.set(id, (value, error) => {
      pending.delete(id);
      window.clearTimeout(timeout);
      if (error) reject(new AndroidError(error));
      else resolve(value);
    });
    port.postMessage(JSON.stringify({ ...request, id }));
  });
}
