"use client";

import { Minimize2 } from "lucide-react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { TimerHourglass } from "@/features/hourglass/hourglass";
import { formatDuration } from "@/lib/format";
import { EASE_OUT_SOFT } from "@/lib/motion";
import { useCategoryPath } from "./category-picker";
import { Countdown } from "./countdown";
import { PHASE_LABEL } from "./format";
import { OrbitalTimer } from "./orbital-timer";
import { PhaseTabs } from "./session-panel";
import { TimerControls, useGuardedTimer } from "./timer-controls";
import { useTimerState } from "./timer-provider";

const subscribeToNothing = () => () => {};

export function FocusModeScreen() {
  const router = useRouter();
  const state = useTimerState();
  const guarded = useGuardedTimer();
  const path = useCategoryPath(state.categoryId);
  const ready = useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
  );

  const exit = useCallback(() => router.replace("/timer/", { scroll: false }), [router]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === "Escape" &&
        !document.querySelector("[role='dialog'], [role='alertdialog']")
      )
        exit();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [exit]);

  if (!ready) return null;

  const view = (
    <motion.main
      aria-label="Immersive focus mode"
      className="fixed inset-0 z-[100] flex min-h-svh flex-col overflow-y-auto bg-background/55 px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.25rem,env(safe-area-inset-top))] backdrop-blur-2xl sm:px-8"
      initial={{ opacity: 0, scale: 1.015 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.65, ease: EASE_OUT_SOFT }}
      data-focus-mode
    >
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-muted-foreground">
          FocusFlow <span className="mx-1 text-brand">/</span> Focus mode
        </p>
        <Button
          variant="ghost"
          size="sm"
          className="border border-border/50 bg-background/95 shadow-sm backdrop-blur-md hover:bg-background/95"
          onClick={exit}
        >
          <Minimize2 aria-hidden="true" />
          Exit focus mode
        </Button>
      </header>

      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center py-6 text-center sm:py-10">
        <p className="mb-4 inline-flex max-w-full items-center rounded-full border border-border/50 bg-background/70 px-4 py-1 text-sm font-medium text-muted-foreground shadow-sm backdrop-blur-md sm:mb-6">
          {state.completion && state.status === "idle"
            ? `${PHASE_LABEL[state.completion.phase]} · ${formatDuration(state.completion.focusedMs)}`
            : [
                PHASE_LABEL[state.phase],
                ...(state.phase === "focus"
                  ? (path?.map((category) => category.name) ?? [])
                  : []),
              ].join(" · ")}
        </p>

        <PhaseTabs
          state={state}
          onSelect={guarded.switchPhase}
          className="w-full max-w-md"
        />

        <div className="mt-4 w-full max-w-[min(74vw,28rem)] sm:mt-6">
          <OrbitalTimer state={state}>
            <TimerHourglass state={state} className="size-full" />
          </OrbitalTimer>
        </div>

        <Countdown
          state={state}
          className="mt-3 text-[clamp(4rem,14vw,8rem)] font-medium tracking-tight"
        />
        <p className="aurora-scrim mt-1 min-h-6 text-sm text-muted-foreground">
          {state.status === "running"
            ? "Stay with this moment."
            : state.status === "paused"
              ? "Your session is paused."
              : "A little focus goes a long way."}
        </p>
        <TimerControls state={state} onReset={guarded.reset} className="mt-6" />
        <p className="mt-6 text-xs text-muted-foreground">
          Your timer and category stay unchanged when you leave focus mode.
        </p>
      </div>

      {guarded.dialog}
    </motion.main>
  );

  return createPortal(view, document.body);
}
