"use client";

import { useLayoutEffect, useRef } from "react";
import { useEffectiveMotion } from "@/features/settings/appearance-store";
import { cn } from "@/lib/utils";
import { progressOf, type TimerState } from "./engine";

type CatPose = "idle" | "run" | "pause" | "rest";

/**
 * A small cat that runs along a track as the phase elapses: the left edge is
 * the start, the right edge the natural end. Its position comes from the
 * timer engine's timestamp-based progress and is written straight to a CSS
 * variable on animation frames (no React renders), like the orbital ring.
 * Poses: idle (standing at the start), run, pause (sitting still where it
 * stopped) and rest (a loaf at the finish after natural completion).
 */
export function TimerCat({
  state,
  className,
}: {
  state: TimerState;
  className?: string;
}) {
  const motionLevel = useEffectiveMotion();
  const rootRef = useRef<HTMLDivElement>(null);

  const running = state.status === "running";
  // Only a phase that ran its full length leaves the cat at the finish line;
  // skipped or ended-early phases return it to the start with the next phase.
  const settled = state.status === "idle" && state.completion?.outcome === "completed";
  const pose: CatPose = settled
    ? "rest"
    : running
      ? "run"
      : state.status === "paused"
        ? "pause"
        : "idle";
  const tone =
    (settled ? state.completion?.phase : state.phase) === "focus" ? "focus" : "break";

  useLayoutEffect(() => {
    let frame = 0;
    let shown = -1;
    const step = () => {
      const p = settled ? 1 : progressOf(state, Date.now());
      const value = Math.round(p * 10_000) / 10_000;
      if (value !== shown) {
        shown = value;
        rootRef.current?.style.setProperty("--cat-p", String(value));
      }
      if (running) frame = requestAnimationFrame(step);
    };
    step();
    return () => cancelAnimationFrame(frame);
  }, [state, settled, running]);

  return (
    <div
      ref={rootRef}
      className={cn("timer-cat", className)}
      data-pose={pose}
      data-tone={tone}
      data-gait={motionLevel === "full" ? "on" : "off"}
      data-testid="timer-cat"
      aria-hidden="true"
    >
      <div className="timer-cat-track">
        <span className="timer-cat-fill" />
      </div>
      <span className="timer-cat-finish" />
      <div className="timer-cat-runner">
        <svg viewBox="0 0 64 38" className="block w-full overflow-visible">
          <g className="timer-cat-stride">
            <g className="timer-cat-legs timer-cat-far">
              <line className="timer-cat-leg is-a" x1="20" y1="25" x2="20" y2="36.4" />
              <line className="timer-cat-leg is-b" x1="41" y1="25" x2="41" y2="36.4" />
            </g>
            <g className="timer-cat-body">
              <path
                className="timer-cat-tail"
                d="M16 19 C 8.5 18, 5 12, 7.5 4.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <rect
                x="13"
                y="13.5"
                width="35"
                height="13.5"
                rx="6.75"
                fill="currentColor"
              />
              <circle cx="50" cy="15" r="7.5" fill="currentColor" />
              <path d="M44.6 10.4 L46.4 2.6 L50.6 8.1 Z" fill="currentColor" />
              <path d="M51.6 8.1 L55.6 2.6 L56.8 10.6 Z" fill="currentColor" />
              <ellipse className="timer-cat-eye" cx="53.6" cy="14" rx="1.15" ry="1.3" />
            </g>
            <g className="timer-cat-legs">
              <line className="timer-cat-leg is-b" x1="17" y1="25" x2="17" y2="36.4" />
              <line className="timer-cat-leg is-a" x1="44" y1="25" x2="44" y2="36.4" />
            </g>
          </g>
          {/* Paused: sitting upright on its haunches, tail resting on the track. */}
          <g className="timer-cat-sit" fill="currentColor" stroke="currentColor">
            <path
              d="M15 31.5 C 7.5 31.5, 4.6 37, 11.5 37.4"
              fill="none"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <line
              className="timer-cat-far"
              x1="35.6"
              y1="25"
              x2="35.6"
              y2="36.4"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <g stroke="none">
              <ellipse cx="23.5" cy="29.2" rx="10" ry="8.3" />
              <ellipse
                cx="32"
                cy="23.6"
                rx="6.6"
                ry="11.6"
                transform="rotate(24 32 23.6)"
              />
              <ellipse cx="31" cy="36.7" rx="3.4" ry="1.3" />
              <circle cx="41.2" cy="11.6" r="7.2" />
              <path d="M35.7 8.2 L37.2 0.6 L41.6 5 Z" />
              <path d="M42.6 4.8 L46.8 0.6 L47.9 8.4 Z" />
              <ellipse className="timer-cat-eye" cx="44.6" cy="11" rx="1.15" ry="1.3" />
            </g>
            <line
              x1="38.6"
              y1="24"
              x2="38.6"
              y2="36.4"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
          </g>
        </svg>
      </div>
    </div>
  );
}
