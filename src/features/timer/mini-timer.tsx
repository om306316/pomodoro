"use client";

import { ArrowUpRight, Pause, Play, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { springs } from "@/lib/motion";
import { useCategoryPath } from "./category-picker";
import { useTimerNow } from "./clock";
import { progressOf, remainingMs, type TimerState } from "./engine";
import { PHASE_LABEL, formatClock } from "./format";
import { useTimer, useTimerState } from "./timer-provider";

const R = 15;
const CIRC = 2 * Math.PI * R;

function MiniTimerCard({ state }: { state: TimerState }) {
  const { actions } = useTimer();
  const now = useTimerNow(state);
  const path = useCategoryPath(state.categoryId);
  const idle = state.status === "idle";
  const running = state.status === "running";
  const progress = idle ? 0 : progressOf(state, now);
  const focus = state.phase === "focus";
  const label = idle
    ? `${PHASE_LABEL[state.phase]} ready`
    : [PHASE_LABEL[state.phase], focus ? path?.at(-1)?.name : null]
        .filter(Boolean)
        .join(" · ");
  const toggleLabel = running
    ? "Pause"
    : state.status === "paused"
      ? "Resume"
      : `Start ${PHASE_LABEL[state.phase].toLowerCase()}`;

  return (
    <motion.div
      role="region"
      aria-label="Active timer"
      className="mini-timer glass pointer-events-auto flex items-center gap-3 rounded-full py-1.5 pr-2 pl-1.5"
      data-tone={focus ? "focus" : "break"}
      initial={{ opacity: 0, y: 24, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 24, scale: 0.94 }}
      transition={springs.smooth}
    >
      <button
        type="button"
        onClick={() => void actions.toggle()}
        aria-label={toggleLabel}
        className="relative grid size-10 shrink-0 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <svg
          viewBox="0 0 36 36"
          className="absolute inset-0 size-full -rotate-90"
          aria-hidden="true"
        >
          <circle
            cx="18"
            cy="18"
            r={R}
            className="fill-none stroke-border"
            strokeWidth="2.5"
          />
          <circle
            cx="18"
            cy="18"
            r={R}
            className="mini-timer-arc fill-none"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray={CIRC}
            strokeDashoffset={CIRC * (1 - progress)}
          />
        </svg>
        {running ? (
          <Pause className="size-4" fill="currentColor" />
        ) : (
          <Play className="size-4 translate-x-px" fill="currentColor" />
        )}
      </button>
      <Link
        href="/timer"
        className="group flex min-w-0 items-center gap-3 rounded-full pr-1 outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={`Open timer: ${label}, ${formatClock(remainingMs(state, now))} left`}
      >
        <span className="min-w-0">
          <span className="block text-[15px] leading-tight font-semibold tabular">
            {formatClock(remainingMs(state, now))}
          </span>
          <span className="block max-w-40 truncate text-[11px] leading-tight text-muted-foreground">
            {state.status === "paused" ? "Paused · " : ""}
            {label}
          </span>
        </span>
        <ArrowUpRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
      </Link>
      {idle && (
        <button
          type="button"
          onClick={() => void actions.dismissCompletion()}
          aria-label="Dismiss"
          className="grid size-7 place-items-center rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="size-3.5" />
        </button>
      )}
    </motion.div>
  );
}

/**
 * Compact floating timer on every page except the timer and focus mode, while
 * a phase is running or paused, or a finished phase is waiting for the next.
 */
export function MiniTimer() {
  const state = useTimerState();
  const pathname = usePathname();
  // Focus mode covers the whole app at once; an exit animation there would
  // only flash underneath it, so the card is removed without one.
  if (pathname.startsWith("/focus")) return null;
  const onTimerPage = pathname.startsWith("/timer");
  const visible = !onTimerPage && (state.status !== "idle" || state.completion !== null);
  return (
    <AnimatePresence>
      {visible && <MiniTimerCard key="mini" state={state} />}
    </AnimatePresence>
  );
}
