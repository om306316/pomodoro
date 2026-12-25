"use client";

import { Bell, BellOff, CheckCircle2, Coffee, Maximize2, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { useCategories } from "@/features/categories/categories-provider";
import { isSelectable } from "@/features/categories/tree";
import { TimerHourglass } from "@/features/hourglass/hourglass";
import { useNotifications } from "@/features/notifications/use-notifications";
import { enterFullscreen } from "@/hooks/use-fullscreen";
import { isAndroid } from "@/lib/android";
import { formatDuration } from "@/lib/format";
import { EASE_OUT_SOFT } from "@/lib/motion";
import { useCategoryPath } from "./category-picker";
import { Countdown } from "./countdown";
import { endsAt, isFocusInProgress, type TimerPhase, type TimerState } from "./engine";
import { PHASE_LABEL, formatPlanned } from "./format";
import { TIMER_CATEGORY_PARAM } from "./links";
import { OrbitalTimer } from "./orbital-timer";
import { PhaseTabs, SessionPanel } from "./session-panel";
import { TimerCat } from "./timer-cat";
import { TimerControls, useGuardedTimer } from "./timer-controls";
import { useTimer, useTimerState } from "./timer-provider";

const PHASE_KEYS: Record<string, TimerPhase> = {
  "1": "focus",
  "2": "short",
  "3": "long",
};

function isTypingTarget(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    !!target.closest(
      "input, textarea, select, [contenteditable='true'], [role='listbox'], [role='menu']",
    )
  );
}

/** Space / K, R, S and 1–3 while the timer page is open. */
function useTimerShortcuts(guarded: ReturnType<typeof useGuardedTimer>) {
  const ref = useRef(guarded);
  useEffect(() => {
    ref.current = guarded;
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey)
        return;
      if (isTypingTarget(event.target)) return;
      if (document.querySelector("[role='dialog'], [role='alertdialog']")) return;
      const { actions, reset, switchPhase } = ref.current;
      const key = event.key.toLowerCase();
      const onControl =
        event.target instanceof HTMLElement &&
        !!event.target.closest("button, a, [role='radio']");
      if ((key === " " && !onControl) || key === "k") {
        event.preventDefault();
        void actions.toggle();
      } else if (key === "r") {
        reset();
      } else if (key === "s") {
        void actions.skip();
      } else if (PHASE_KEYS[key]) {
        switchPhase(PHASE_KEYS[key]);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}

/** `/timer/?category=<id>` (from a category card) preselects it, then cleans the URL. */
function useCategoryHandOff() {
  const router = useRouter();
  const { store, actions } = useTimer();
  const { byId, loading } = useCategories();
  const handled = useRef(false);
  useEffect(() => {
    if (loading || handled.current) return;
    const id = new URLSearchParams(window.location.search).get(TIMER_CATEGORY_PARAM);
    if (!id) return;
    handled.current = true;
    router.replace("/timer/", { scroll: false });
    const state = store.getState();
    if (isFocusInProgress(state)) {
      toast("A focus session is already running", {
        description: "End it or let it finish to switch category.",
      });
      return;
    }
    if (!isSelectable(byId, id)) {
      toast.error("That category isn’t available for new sessions");
      return;
    }
    void actions.setCategory(id);
    if (state.status === "idle" && state.phase !== "focus")
      void actions.switchPhase("focus");
  }, [loading, byId, router, store, actions]);
}

function describe(state: TimerState): string {
  const phase = PHASE_LABEL[state.phase];
  if (state.status === "running") return `${phase} running`;
  if (state.status === "paused") return `${phase} paused`;
  return `${phase} ready`;
}

/**
 * The line under the countdown: planned length / end time, or, after a phase
 * ends, a one-line summary in the same place (so the controls never move).
 */
function StatusLine({ state }: { state: TimerState }) {
  const { actions } = useTimer();
  const done = state.completion;
  const path = useCategoryPath(done?.categoryId ?? null);
  const show = done !== null && state.status === "idle";
  let title = "";
  let detail = "";
  if (done) {
    const where = path?.at(-1)?.name;
    const spent = `${formatDuration(done.focusedMs)}${where ? ` on ${where}` : ""}`;
    if (done.phase === "focus" && done.outcome === "completed") {
      title = "Focus session complete";
      detail = spent;
    } else if (done.phase === "focus" && done.outcome === "partial") {
      title = "Session ended early";
      detail = `${spent} saved`;
    } else if (done.phase === "focus") {
      title = "Session discarded";
      detail = "under a minute isn’t recorded";
    } else {
      title = "Break complete";
      detail = "ready when you are";
    }
  }
  const Icon = done?.phase === "focus" ? CheckCircle2 : Coffee;
  return (
    <div className="mt-1 flex h-8 max-w-full items-center justify-center">
      <AnimatePresence mode="wait" initial={false}>
        {show ? (
          <motion.div
            key={`done-${done.at}`}
            role="status"
            className="flex max-w-full min-w-0 items-center gap-2 text-sm"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.35, ease: EASE_OUT_SOFT }}
            data-completion={done.outcome}
          >
            <Icon
              className={
                done.phase === "focus"
                  ? "size-4 shrink-0 text-brand"
                  : "size-4 shrink-0 text-success"
              }
              aria-hidden="true"
            />
            <span className="min-w-0 truncate">
              <span className="font-medium">{title}</span>
              <span className="text-muted-foreground"> · {detail}</span>
            </span>
            <button
              type="button"
              onClick={() => void actions.dismissCompletion()}
              aria-label="Dismiss"
              className="grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-3.5" />
            </button>
          </motion.div>
        ) : (
          <motion.p
            key="planned"
            className="text-sm text-muted-foreground"
            data-testid="timer-planned"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
          >
            <EndsAt state={state} />
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
function EndsAt({ state }: { state: TimerState }) {
  const end = endsAt(state);
  const planned = formatPlanned(state.durationMs);
  if (state.status === "running" && end !== null) {
    const time = new Date(end).toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    });
    return (
      <>
        {planned} · ends at {time}
      </>
    );
  }
  if (state.status === "paused") return <>{planned} · paused</>;
  return <>{planned}</>;
}

function AndroidAlerts() {
  const { enabled, permission, setEnabled, openSettings } = useNotifications({
    running: true,
  });
  const Icon = enabled ? Bell : BellOff;
  return (
    <Button
      variant="ghost"
      className="mr-auto h-8 rounded-full bg-[var(--glass-bg)] px-3 lg:h-9"
      aria-pressed={enabled}
      aria-label="Android notifications"
      title="Show time left when you leave the app and notify when the timer ends"
      disabled={permission === "unsupported"}
      onClick={() =>
        permission === "denied" ? openSettings() : void setEnabled(!enabled)
      }
    >
      <Icon aria-hidden="true" />
      {enabled ? "Alerts on" : "Enable alerts"}
    </Button>
  );
}

export function TimerScreen() {
  const router = useRouter();
  const state = useTimerState();
  const guarded = useGuardedTimer();
  const path = useCategoryPath(state.categoryId);
  useTimerShortcuts(guarded);
  useCategoryHandOff();

  const category = state.phase === "focus" ? path : null;

  return (
    <>
      {/* Desktop: the grid is exactly one viewport tall (minus the shell's top
          padding, any banner and a slim bottom margin; the negative margin
          reclaims most of the shell's bottom padding) so the whole timer fits
          without scrolling; the ring takes whatever height the other rows leave. */}
      <div className="grid items-start gap-x-8 gap-y-4 max-lg:gap-y-3 lg:-mb-10 lg:h-[calc(var(--timer-height)_-_var(--app-banner-h)_-_4rem)] lg:min-h-[30rem] lg:grid-cols-[minmax(0,1fr)_340px] lg:grid-rows-[auto_minmax(0,1fr)] xl:gap-x-12">
        <div className="flex justify-end max-lg:-mt-4 lg:col-start-2 lg:row-start-1">
          {isAndroid && <AndroidAlerts />}
          <Button
            variant="ghost"
            className="h-8 rounded-full border-brand/45 bg-[var(--glass-bg)] px-3.5 text-foreground shadow-[0_8px_28px_-14px_var(--brand)] backdrop-blur-xl hover:border-brand/80 lg:h-9 lg:px-4 [&_svg]:text-brand"
            onClick={() => {
              // Same click as the navigation, so the browser grants fullscreen.
              enterFullscreen();
              router.push("/focus/", { scroll: false });
            }}
          >
            <Maximize2 aria-hidden="true" />
            Focus mode
          </Button>
        </div>

        <div className="flex min-w-0 flex-col lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:h-full">
          {/* On phones and short screens the clock and controls matter more
              than the intro: keep the heading for assistive tech only. */}
          <PageHeader
            className="max-sm:sr-only short:sr-only lg:mb-4"
            eyebrow="Focus timer"
            title="Deep work, one session at a time"
            description="Pick a category, start the clock and let the sand run. Your time is saved even if you close the tab."
          />

          <section
            aria-label="Timer"
            className="flex flex-col items-center lg:min-h-0 lg:flex-1"
            data-timer-status={state.status}
            data-timer-phase={state.phase}
          >
            <PhaseTabs
              state={state}
              onSelect={guarded.switchPhase}
              className="w-full max-w-md shrink-0"
            />

            {/* The top minute label floats just above the ring's box: the top
                padding keeps it clear of the phase tabs. On phones the height
                clamp absorbs that padding and the progress cat's row so Start
                and the cat stay above the tab bar. */}
            <div className="mt-3 w-full max-w-[clamp(9.5rem,calc(var(--timer-height)_-_31rem),30rem)] px-5 pt-3.5 sm:mt-6 lg:mt-3 lg:flex lg:min-h-0 lg:max-w-none lg:flex-1 lg:items-center lg:justify-center lg:px-0 lg:pt-4 lg:[container-type:size]">
              <div className="w-full lg:size-[min(100cqw,100cqh,30rem)]">
                <OrbitalTimer state={state}>
                  <TimerHourglass state={state} className="size-full" />
                </OrbitalTimer>
              </div>
            </div>

            <div className="aurora-text mt-1 flex shrink-0 flex-col items-center text-center">
              <p className="flex max-w-full items-center gap-2 text-sm font-medium text-muted-foreground">
                <span
                  className={
                    state.phase === "focus"
                      ? "size-2 rounded-full bg-brand shadow-[0_0_10px_var(--brand)]"
                      : "size-2 rounded-full bg-success shadow-[0_0_10px_var(--success)]"
                  }
                  aria-hidden="true"
                />
                <span className="truncate">
                  {PHASE_LABEL[state.phase]}
                  {category && (
                    <>
                      {" · "}
                      <span className="text-foreground">
                        {category.map((c) => c.name).join(" › ")}
                      </span>
                    </>
                  )}
                </span>
              </p>
              <Countdown
                state={state}
                className="mt-1 text-[clamp(3.5rem,12vw,6rem)] max-sm:[@media(max-height:43.75rem)]:text-[3rem] sm:mt-2 lg:mt-1 lg:text-[clamp(3.25rem,9.5svh,6rem)]"
              />
              <StatusLine state={state} />
            </div>

            <TimerControls
              state={state}
              onReset={guarded.reset}
              className="mt-3 shrink-0 sm:mt-5 lg:mt-3"
            />
            <TimerCat
              state={state}
              className="mt-2 w-full max-w-md shrink-0 sm:mt-4 lg:mt-3"
            />
            <p className="sr-only" aria-live="polite">
              {describe(state)}
            </p>
          </section>
        </div>

        <SessionPanel
          state={state}
          className="lg:col-start-2 lg:row-start-2 lg:max-h-full lg:overflow-y-auto short:space-y-4 short:p-4"
        />
      </div>
      {guarded.dialog}
    </>
  );
}
