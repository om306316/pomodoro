"use client";

import { useTheme } from "next-themes";
import {
  Component,
  Suspense,
  lazy,
  memo,
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useVisualMode } from "@/components/three/visual-mode";
import { useEffectiveMotion } from "@/features/settings/appearance-store";
import { useTimerNow } from "@/features/timer/clock";
import type { TimerState } from "@/features/timer/engine";
import { useTimer } from "@/features/timer/timer-provider";
import { cn } from "@/lib/utils";
import { hourglassFrame } from "./frame";
import { Hourglass2D } from "./hourglass-2d";

type Hourglass3DComponent = (typeof import("./hourglass-3d"))["default"];

let hourglass3DModule: Promise<{ default: Hourglass3DComponent }> | null = null;
let loadedHourglass3D: Hourglass3DComponent | null = null;

/** Starts (once) loading the 3D hourglass code; later mounts render it at once. */
export function preloadHourglass3D() {
  hourglass3DModule ??= import("./hourglass-3d").then(
    (module) => {
      loadedHourglass3D = module.default;
      return module;
    },
    (error: unknown) => {
      // Not cached: a later visit (e.g. back online) tries the download again.
      hourglass3DModule = null;
      throw error;
    },
  );
  return hourglass3DModule;
}

/** Shows the SVG hourglass if the 3D code can't be downloaded (e.g. offline). */
class LoadFailureBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

const LABEL = "Hourglass showing how much of the current phase has passed";

/** SVG hourglass that repaints once per displayed second. */
function LiveHourglass2D({
  state,
  className,
}: {
  state: TimerState;
  className?: string;
}) {
  const now = useTimerNow(state);
  return (
    <Hourglass2D
      frame={hourglassFrame(state, Math.max(now, state.segmentStartedAt ?? 0))}
      className={className}
      label={LABEL}
    />
  );
}

const Scene3D = memo(function Scene3D({
  state,
  className,
}: {
  state: TimerState;
  className?: string;
}) {
  const { store } = useTimer();
  const motion = useEffectiveMotion();
  const { resolvedTheme } = useTheme();
  const read = useCallback(() => hourglassFrame(store.getState(), Date.now()), [store]);
  // Chosen once per mount so the canvas is never remounted mid-session. Once
  // the code is loaded it renders synchronously; otherwise a fresh lazy
  // wrapper (React caches a failed one for good) waits for the download.
  const [Hourglass3D] = useState(() => loadedHourglass3D ?? lazy(preloadHourglass3D));
  // The SVG is only for real failures (no WebGL, lost context); while the 3D
  // code loads the same box stays empty rather than flashing another drawing.
  const failure = <LiveHourglass2D state={state} className={className} />;
  return (
    <LoadFailureBoundary fallback={failure}>
      <Suspense fallback={<div className={className} aria-hidden="true" />}>
        <Hourglass3D
          read={read}
          fallback={failure}
          version={state.rev}
          running={state.status === "running"}
          ambient={motion === "full"}
          light={resolvedTheme === "light"}
          className={className}
          label={LABEL}
        />
      </Suspense>
    </LoadFailureBoundary>
  );
});

/**
 * The timer's hourglass: real-time 3D when the device and settings allow it,
 * otherwise the SVG version; nothing when the user turned it off. Both only
 * read the timer state; neither affects timing.
 */
export function TimerHourglass({
  state,
  className,
}: {
  state: TimerState;
  className?: string;
}) {
  const mode = useVisualMode();
  if (mode === null) return <div className={cn(className)} aria-hidden="true" />;
  if (mode === "none") return null;
  if (mode === "2d") return <LiveHourglass2D state={state} className={className} />;
  return <Scene3D state={state} className={className} />;
}

/**
 * Loads the 3D hourglass in an idle moment after sign-in when it will be
 * used, so opening the timer or Focus Mode doesn't wait for the download.
 */
export function Hourglass3DPreload() {
  const mode = useVisualMode();
  useEffect(() => {
    if (mode !== "3d") return;
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } })
      .connection;
    if (connection?.saveData) return;
    if (typeof window.requestIdleCallback !== "function") {
      const id = window.setTimeout(() => void preloadHourglass3D().catch(() => {}), 300);
      return () => window.clearTimeout(id);
    }
    const id = window.requestIdleCallback(
      () => void preloadHourglass3D().catch(() => {}),
      { timeout: 2000 },
    );
    return () => window.cancelIdleCallback(id);
  }, [mode]);
  return null;
}
