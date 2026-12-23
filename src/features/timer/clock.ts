"use client";

import { useEffect, useRef, useState } from "react";
import { endsAt, type TimerState } from "./engine";

/**
 * Current time for rendering a countdown. Re-renders only when the displayed
 * second changes (aligned to the phase end), never on every frame. The value
 * is for display only; the engine always computes from `Date.now()`.
 */
export function useTimerNow(state: TimerState, stepMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (state.status !== "running") return;
    const due = endsAt(state);
    let id = 0;
    const schedule = () => {
      const remaining = due !== null ? due - Date.now() : stepMs;
      const delay = remaining > 0 ? ((remaining - 1) % stepMs) + 1 : stepMs;
      id = window.setTimeout(() => {
        setNow(Date.now());
        schedule();
      }, delay + 4);
    };
    const refresh = () => {
      if (document.visibilityState === "visible") setNow(Date.now());
    };
    const kick = window.setTimeout(() => setNow(Date.now()), 0);
    schedule();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(id);
      window.clearTimeout(kick);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [state, stepMs]);

  return now;
}

/**
 * Runs `callback(now)` on every animation frame while `active`, and once
 * whenever `key` changes while inactive. Browsers stop animation frames in
 * hidden tabs, so the loop costs nothing in the background.
 */
export function useFrameLoop(
  callback: (now: number) => void,
  active: boolean,
  key: unknown = null,
) {
  const ref = useRef(callback);
  useEffect(() => {
    ref.current = callback;
  });
  useEffect(() => {
    ref.current(Date.now());
    if (!active) return;
    let id = 0;
    const loop = () => {
      ref.current(Date.now());
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [active, key]);
}
