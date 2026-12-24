"use client";

import { Expand, Minimize2, Shrink } from "lucide-react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { useCallback, useEffect, useLayoutEffect, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { TimerHourglass } from "@/features/hourglass/hourglass";
import { exitFullscreen, useFullscreen } from "@/hooks/use-fullscreen";
import { formatDuration } from "@/lib/format";
import { EASE_OUT_SOFT } from "@/lib/motion";
import { useCategoryPath } from "./category-picker";
import { Countdown } from "./countdown";
import { PHASE_LABEL } from "./format";
import { OrbitalTimer } from "./orbital-timer";
import { PhaseTabs } from "./session-panel";
import { TimerCat } from "./timer-cat";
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
  const fullscreen = useFullscreen();
  const { supported: canFullscreen, toggle } = fullscreen;
  const toggleFullscreen = useCallback(() => {
    toggle().catch(() => toast.error("Fullscreen isn’t available right now"));
  }, [toggle]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Esc while fullscreen only leaves fullscreen: the browser handles that
    // key itself, and some browsers also pass it to the page just after.
    let leftFullscreenAt = -Infinity;
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) leftFullscreenAt = performance.now();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (document.querySelector("[role='dialog'], [role='alertdialog']")) return;
      if (event.key === "Escape") {
        if (document.fullscreenElement || performance.now() - leftFullscreenAt < 600)
          return;
        exit();
      } else if (
        event.key.toLowerCase() === "f" &&
        canFullscreen &&
        !event.repeat &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !(
          event.target instanceof HTMLElement &&
          event.target.closest("input, textarea, select, [contenteditable='true']")
        )
      ) {
        event.preventDefault();
        toggleFullscreen();
      }
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [exit, canFullscreen, toggleFullscreen]);

  // The app shell stays mounted (the timer keeps running) but isn't drawn,
  // focusable or announced while focus mode covers it. A layout effect runs
  // before the first paint, so the shell never shows through the backdrop.
  useLayoutEffect(() => {
    const shell = document.querySelector<HTMLElement>("[data-app-shell]");
    if (!shell) return;
    shell.inert = true;
    shell.dataset.covered = "";
    return () => {
      shell.inert = false;
      delete shell.dataset.covered;
    };
  }, []);

  // Leaving focus mode (button, Esc or navigation) also leaves fullscreen.
  // Deferred and checked so a development StrictMode remount doesn't undo the
  // fullscreen the entry click requested.
  useEffect(
    () => () => {
      window.setTimeout(() => {
        if (!document.querySelector("[data-focus-mode]"))
          void exitFullscreen().catch(() => {});
      }, 0);
    },
    [],
  );

  if (!ready) return null;

  const status =
    state.completion && state.status === "idle"
      ? `${PHASE_LABEL[state.completion.phase]} · ${formatDuration(state.completion.focusedMs)}`
      : [
          PHASE_LABEL[state.phase],
          ...(state.phase === "focus"
            ? (path?.map((category) => category.name) ?? [])
            : []),
        ].join(" · ");
  const pill =
    "max-w-full truncate rounded-full border border-border/50 bg-background/70 px-4 py-1 text-sm font-medium text-muted-foreground shadow-sm backdrop-blur-md";

  // Everything fits one viewport: fixed rows (header, tabs, digits, controls)
  // keep their size and the orbital ring takes the remaining height. z-45
  // covers the shell's z-40 bars but stays under z-50 dialogs and tooltips,
  // which portal to the body. The backdrop is there from the first frame (the
  // shell under it is hidden by CSS); only the content eases in.
  const enter = {
    initial: { opacity: 0, y: 10 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.4, ease: EASE_OUT_SOFT },
  };
  const view = (
    <main
      aria-label="Immersive focus mode"
      className="fixed inset-0 z-[45] flex flex-col overflow-y-auto bg-background/55 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] backdrop-blur-2xl sm:px-8"
      data-focus-mode
    >
      <motion.header
        {...enter}
        className="mx-auto grid w-full max-w-6xl shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]"
      >
        <p className="truncate text-xs font-semibold uppercase tracking-[0.24em] text-muted-foreground">
          FocusFlow <span className="mx-1 text-brand">/</span> Focus mode
        </p>
        <p className={`${pill} hidden sm:inline-block sm:max-w-[40vw]`}>{status}</p>
        <div className="flex items-center justify-end gap-2">
          {canFullscreen && (
            <Button
              variant="ghost"
              size="sm"
              className="border border-brand/45 bg-background/95 shadow-sm backdrop-blur-md hover:bg-background/95 [&_svg]:text-brand"
              onClick={toggleFullscreen}
              aria-keyshortcuts="F"
              title={fullscreen.active ? "Exit fullscreen (F)" : "Fullscreen (F)"}
              data-fullscreen={fullscreen.active}
            >
              {fullscreen.active ? (
                <Shrink aria-hidden="true" />
              ) : (
                <Expand aria-hidden="true" />
              )}
              <span className="max-lg:sr-only">
                {fullscreen.active ? "Exit fullscreen" : "Fullscreen"}
              </span>
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            className="border border-border/50 bg-background/95 shadow-sm backdrop-blur-md hover:bg-background/95"
            onClick={exit}
          >
            <Minimize2 aria-hidden="true" />
            Exit focus mode
          </Button>
        </div>
      </motion.header>

      <motion.div
        {...enter}
        className="mx-auto flex min-h-[30rem] w-full max-w-4xl flex-1 flex-col items-center pt-4 text-center"
      >
        <p className={`${pill} mb-3 inline-block shrink-0 sm:hidden`}>{status}</p>

        <PhaseTabs
          state={state}
          onSelect={guarded.switchPhase}
          className="w-full max-w-md shrink-0"
        />

        {/* Top padding keeps the ring's top minute label clear of the tabs. */}
        <div className="mt-3 flex min-h-0 w-full flex-1 items-center justify-center pt-4 [container-type:size]">
          <div className="size-[min(100cqw,100cqh,36rem)]">
            <OrbitalTimer state={state}>
              <TimerHourglass state={state} className="size-full" />
            </OrbitalTimer>
          </div>
        </div>

        <Countdown
          state={state}
          className="mt-2 shrink-0 text-[clamp(3.25rem,min(11svh,22vw),8rem)]"
        />
        <p className="aurora-text mt-2 min-h-5 shrink-0 text-sm text-muted-foreground">
          {state.status === "running"
            ? "Stay with this moment."
            : state.status === "paused"
              ? "Your session is paused."
              : "A little focus goes a long way."}
        </p>
        <TimerControls state={state} onReset={guarded.reset} className="mt-3 shrink-0" />
        <TimerCat state={state} className="mt-4 w-full max-w-xl shrink-0" />
        <p className="mt-3 shrink-0 text-xs text-muted-foreground">
          Your timer and category stay unchanged when you leave focus mode.
        </p>
      </motion.div>

      {guarded.dialog}
    </main>
  );

  return createPortal(view, document.body);
}
