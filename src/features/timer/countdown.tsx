"use client";

import { AnimatePresence, motion } from "motion/react";
import { EASE_OUT_SOFT } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { useTimerNow } from "./clock";
import { remainingMs, type TimerState } from "./engine";
import { formatClock, spokenClock } from "./format";

/**
 * Large countdown. Re-renders once per displayed second; each digit rolls
 * when it changes. The accessible text is a role="timer" region, which screen
 * readers do not announce every second.
 */
export function Countdown({
  state,
  className,
}: {
  state: TimerState;
  className?: string;
}) {
  const now = useTimerNow(state);
  const remaining = remainingMs(state, now);
  const text = formatClock(remaining);

  return (
    <div className={cn("relative font-mono leading-none tabular", className)}>
      <span className="sr-only" role="timer">
        {spokenClock(remaining)} remaining
      </span>
      <span aria-hidden="true" className="inline-flex" data-countdown={text}>
        {text.split("").map((char, i) =>
          char === ":" ? (
            <span key={`sep-${i}`} className="-mx-[0.04em] opacity-55">
              :
            </span>
          ) : (
            // Old and new digit share one grid cell, so neither leaves the
            // clipped slot while they roll. The new digit waits for most of
            // the old one's exit so the two are never legible at once.
            <span
              key={i}
              className="relative inline-grid w-[1ch] justify-items-center overflow-hidden [clip-path:inset(0)]"
            >
              <AnimatePresence initial={false}>
                <motion.span
                  key={char}
                  className="[grid-area:1/1]"
                  initial={{ y: "-45%", opacity: 0, filter: "blur(2px)" }}
                  animate={{ y: "0%", opacity: 1, filter: "blur(0px)" }}
                  exit={{
                    y: "30%",
                    opacity: 0,
                    filter: "blur(2px)",
                    transition: { duration: 0.14, ease: "easeIn" },
                  }}
                  transition={{
                    duration: 0.3,
                    delay: 0.1,
                    ease: EASE_OUT_SOFT,
                  }}
                >
                  {char}
                </motion.span>
              </AnimatePresence>
            </span>
          ),
        )}
      </span>
    </div>
  );
}
