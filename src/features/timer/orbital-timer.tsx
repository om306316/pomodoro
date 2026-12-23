"use client";

import { AnimatePresence, motion } from "motion/react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useEffectiveMotion } from "@/features/settings/appearance-store";
import { cn } from "@/lib/utils";
import { progressOf, type TimerState } from "./engine";

const SIZE = 440;
const C = SIZE / 2;
const ARC_R = 178;
const CIRCUMFERENCE = 2 * Math.PI * ARC_R;

function minuteMarks(durationMs: number): number[] {
  const minutes = Math.round(durationMs / 60_000);
  const step =
    minutes <= 10 ? 2 : minutes <= 30 ? 5 : minutes <= 60 ? 10 : minutes <= 120 ? 15 : 30;
  const marks: number[] = [];
  for (let m = 0; m < minutes; m += step) marks.push(m);
  return marks;
}

const polar = (r: number, turn: number) => {
  const angle = turn * 2 * Math.PI - Math.PI / 2;
  return [C + r * Math.cos(angle), C + r * Math.sin(angle)] as const;
};

/** Deterministic "random" particles so server and client markup match. */
const PARTICLES = Array.from({ length: 14 }, (_, i) => {
  const a = Math.sin(i * 12.9898) * 43758.5453;
  const b = Math.sin(i * 78.233) * 12345.678;
  const r1 = a - Math.floor(a);
  const r2 = b - Math.floor(b);
  return {
    radius: 140 + r1 * 78,
    start: r2,
    size: 1 + ((i * 7) % 3) * 0.6,
    duration: 50 + r1 * 70,
    reverse: i % 3 === 0,
    delay: -r2 * 8,
  };
});

/** A ring tilted into 3D around the hourglass; drawn in two halves so it can pass behind it. */
function TiltedOrbit({
  half,
  tilt,
  duration,
  reverse,
}: {
  half: "back" | "front";
  tilt: number;
  duration: number;
  reverse?: boolean;
}) {
  return (
    <div
      className="orbit-plane-wrap"
      style={{ "--orbit-tilt": `${tilt}deg` } as CSSProperties}
      aria-hidden="true"
    >
      <div className={cn("orbit-plane", half === "back" ? "orbit-back" : "orbit-front")}>
        <div
          className={cn("orbit-spin", reverse && "orbit-reverse")}
          style={{ animationDuration: `${duration}s` }}
        >
          <span className="orbit-satellite" />
        </div>
      </div>
    </div>
  );
}

/**
 * Futuristic rings around the hourglass. Progress is written straight to the
 * SVG on animation frames (no React renders); orbit rotations are CSS
 * animations that pause whenever the timer is not running.
 */
export function OrbitalTimer({
  state,
  children,
  className,
}: {
  state: TimerState;
  children?: ReactNode;
  className?: string;
}) {
  const motionLevel = useEffectiveMotion();
  const animate = motionLevel === "full";
  const rootRef = useRef<HTMLDivElement>(null);
  const arcRef = useRef<SVGCircleElement>(null);
  const glowRef = useRef<SVGCircleElement>(null);
  const headRef = useRef<SVGGElement>(null);
  const shown = useRef(-1);
  // Completions that happen while this view is open get a pulse (not old ones).
  const [mountedAt] = useState(() => Date.now());

  const running = state.status === "running";
  const settled = state.status === "idle" && state.completion?.outcome === "completed";
  const tone =
    (settled ? state.completion?.phase : state.phase) === "focus" ? "focus" : "break";
  const marks = useMemo(() => minuteMarks(state.durationMs), [state.durationMs]);

  useEffect(() => {
    let frame = 0;
    const write = (p: number) => {
      const offset = CIRCUMFERENCE * (1 - p);
      arcRef.current?.setAttribute("stroke-dashoffset", offset.toFixed(2));
      glowRef.current?.setAttribute("stroke-dashoffset", offset.toFixed(2));
      headRef.current?.setAttribute(
        "transform",
        `rotate(${(p * 360).toFixed(3)} ${C} ${C})`,
      );
      rootRef.current?.style.setProperty("--p", p.toFixed(4));
    };
    const step = () => {
      const goal = settled ? 1 : progressOf(state, Date.now());
      let p = shown.current;
      if (p < 0 || !animate) p = goal;
      else if (Math.abs(goal - p) > 0.003) p += (goal - p) * 0.1;
      else p = goal;
      // Skip sub-pixel changes so long sessions cost almost nothing per frame.
      if (Math.abs(p - shown.current) * CIRCUMFERENCE > 0.25 || p === goal) {
        shown.current = p;
        write(p);
      }
      if (running || Math.abs(goal - p) > 1e-4) frame = requestAnimationFrame(step);
    };
    step();
    return () => cancelAnimationFrame(frame);
  }, [state, settled, running, animate]);

  const justCompleted =
    animate &&
    state.completion?.outcome === "completed" &&
    state.completion.at >= mountedAt - 1_500;

  return (
    <div
      ref={rootRef}
      className={cn("orbital relative aspect-square w-full select-none", className)}
      data-running={running}
      data-tone={tone}
      data-settled={settled}
    >
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="absolute inset-0 size-full overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="orbital-arc" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" className="orbital-stop-a" />
            <stop offset="1" className="orbital-stop-b" />
          </linearGradient>
          <filter id="orbital-blur" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="7" />
          </filter>
        </defs>

        <g className="orbital-ticks">
          {Array.from({ length: 60 }, (_, i) => {
            const major = i % 5 === 0;
            const [x1, y1] = polar(major ? 202 : 207, i / 60);
            const [x2, y2] = polar(213, i / 60);
            return (
              <line
                key={i}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                className={major ? "orbital-tick-major" : "orbital-tick"}
              />
            );
          })}
        </g>

        <g className="orbit-spin orbit-svg" style={{ animationDuration: "160s" }}>
          <circle cx={C} cy={C} r={194} className="orbital-dashed" />
          <circle cx={C} cy={C - 194} r={2.4} className="orbital-satellite" />
          <circle cx={C} cy={C + 194} r={1.6} className="orbital-satellite dim" />
        </g>
        <g
          className="orbit-spin orbit-reverse orbit-svg"
          style={{ animationDuration: "110s" }}
        >
          <circle cx={C} cy={C} r={160} className="orbital-faint" />
          <circle cx={C + 160} cy={C} r={2} className="orbital-satellite" />
        </g>

        {PARTICLES.map((p, i) => {
          const [x, y] = polar(p.radius, p.start);
          return (
            <g
              key={i}
              className={cn("orbit-spin orbit-svg", p.reverse && "orbit-reverse")}
              style={{ animationDuration: `${p.duration}s` }}
            >
              <circle
                cx={x}
                cy={y}
                r={p.size}
                className="orbital-particle"
                style={{ animationDelay: `${p.delay}s` }}
              />
            </g>
          );
        })}

        <circle cx={C} cy={C} r={ARC_R} className="orbital-track" />
        <circle
          ref={glowRef}
          cx={C}
          cy={C}
          r={ARC_R}
          className="orbital-glow"
          filter="url(#orbital-blur)"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE}
          transform={`rotate(-90 ${C} ${C})`}
        />
        <circle
          ref={arcRef}
          cx={C}
          cy={C}
          r={ARC_R}
          className="orbital-arc"
          stroke="url(#orbital-arc)"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE}
          transform={`rotate(-90 ${C} ${C})`}
        />
        <g ref={headRef}>
          <circle cx={C} cy={C - ARC_R} r={9} className="orbital-head-glow" />
          <circle cx={C} cy={C - ARC_R} r={3.6} className="orbital-head" />
        </g>
      </svg>

      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        {marks.map((m, i) => {
          const turn = m / Math.round(state.durationMs / 60_000);
          const [x, y] = polar(226, turn);
          return (
            <span
              key={m}
              className="orbital-mark"
              style={
                {
                  left: `${(x / SIZE) * 100}%`,
                  top: `${(y / SIZE) * 100}%`,
                  animationDelay: `${-i * 0.9}s`,
                } as CSSProperties
              }
            >
              {m}
            </span>
          );
        })}
      </div>

      <div className="orbit-stage pointer-events-none absolute inset-0">
        <TiltedOrbit half="back" tilt={-16} duration={38} />
        <TiltedOrbit half="back" tilt={21} duration={52} reverse />
      </div>

      <div className="absolute inset-[17%]">{children}</div>

      <div className="orbit-stage pointer-events-none absolute inset-0">
        <TiltedOrbit half="front" tilt={-16} duration={38} />
        <TiltedOrbit half="front" tilt={21} duration={52} reverse />
      </div>

      <AnimatePresence>
        {justCompleted && (
          <motion.div
            key={state.completion?.at}
            className="orbital-pulse pointer-events-none absolute inset-[9%] rounded-full"
            initial={{ opacity: 0.9, scale: 0.92 }}
            animate={{ opacity: 0, scale: 1.16 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.8, ease: [0.22, 1, 0.36, 1] }}
            aria-hidden="true"
          />
        )}
      </AnimatePresence>
    </div>
  );
}
