"use client";

import { useTheme } from "next-themes";
import { Suspense, lazy, memo, useCallback } from "react";
import { useVisualMode } from "@/components/three/visual-mode";
import { useEffectiveMotion } from "@/features/settings/appearance-store";
import { useTimerNow } from "@/features/timer/clock";
import type { TimerState } from "@/features/timer/engine";
import { useTimer } from "@/features/timer/timer-provider";
import { cn } from "@/lib/utils";
import { hourglassFrame } from "./frame";
import { Hourglass2D } from "./hourglass-2d";

const Hourglass3D = lazy(() => import("./hourglass-3d"));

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
  const fallback = <LiveHourglass2D state={state} className={className} />;
  return (
    <Suspense fallback={fallback}>
      <Hourglass3D
        read={read}
        fallback={fallback}
        version={state.rev}
        running={state.status === "running"}
        ambient={motion === "full"}
        light={resolvedTheme === "light"}
        className={className}
        label={LABEL}
      />
    </Suspense>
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
