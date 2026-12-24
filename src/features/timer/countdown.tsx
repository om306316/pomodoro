"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffectiveMotion } from "@/features/settings/appearance-store";
import { EASE_OUT_SOFT } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { useTimerNow } from "./clock";
import { remainingMs, type TimerState } from "./engine";
import { formatClock, spokenClock } from "./format";

/**
 * Large countdown in the app's sans (light weight, tabular figures, so the
 * width never jitters) with a soft theme-tinted fill and rounded colon dots;
 * styles live in globals.css (.countdown). Re-renders once per displayed
 * second; each digit glides in when it changes, as a plain crossfade with
 * reduced motion and instantly with motion off. The accessible text is a
 * role="timer" region, which screen readers do not announce every second.
 */
export function Countdown({
  state,
  className,
}: {
  state: TimerState;
  className?: string;
}) {
  const now = useTimerNow(state);
  const motionLevel = useEffectiveMotion();
  const remaining = remainingMs(state, now);
  const text = formatClock(remaining);
  const glide = motionLevel === "full";

  return (
    <div
      className={cn("countdown relative leading-none", className)}
      data-status={state.status}
    >
      <span className="sr-only" role="timer">
        {spokenClock(remaining)} remaining
      </span>
      <span
        aria-hidden="true"
        className="countdown-glyphs inline-flex"
        data-countdown={text}
      >
        {text.split("").map((char, i) =>
          char === ":" ? (
            <span key={`sep-${i}`} className="countdown-colon">
              <span data-decorative-motion />
              <span data-decorative-motion />
            </span>
          ) : (
            // Old and new digit share one grid cell, so neither leaves the
            // clipped slot while they move. The new digit waits for most of
            // the old one's exit so the two are never legible at once.
            <span
              key={i}
              className="relative inline-grid w-[1ch] justify-items-center overflow-hidden [clip-path:inset(0)]"
            >
              {motionLevel === "off" ? (
                <span className="countdown-digit [grid-area:1/1]">{char}</span>
              ) : (
                <AnimatePresence initial={false}>
                  <motion.span
                    key={char}
                    className="countdown-digit [grid-area:1/1]"
                    initial={
                      glide
                        ? { y: "-28%", opacity: 0, filter: "blur(6px)" }
                        : { opacity: 0 }
                    }
                    animate={{ y: "0%", opacity: 1, filter: "blur(0px)" }}
                    exit={{
                      ...(glide ? { y: "22%", filter: "blur(6px)" } : {}),
                      opacity: 0,
                      transition: { duration: 0.2, ease: "easeIn" },
                    }}
                    transition={{ duration: 0.45, delay: 0.12, ease: EASE_OUT_SOFT }}
                  >
                    {char}
                  </motion.span>
                </AnimatePresence>
              )}
            </span>
          ),
        )}
      </span>
    </div>
  );
}
