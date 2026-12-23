"use client";

import { Pause, Play, RotateCcw, SkipForward } from "lucide-react";
import { motion } from "motion/react";
import { useState, type ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatDuration } from "@/lib/format";
import { springs } from "@/lib/motion";
import { cn } from "@/lib/utils";
import {
  MIN_PARTIAL_MS,
  elapsedMs,
  isFocusInProgress,
  isStarted,
  type TimerPhase,
  type TimerState,
} from "./engine";
import { PHASE_LABEL } from "./format";
import { useTimer } from "./timer-provider";

interface Confirmation {
  title: string;
  description: string;
  confirm: string;
  destructive?: boolean;
  run: () => void;
}

/**
 * Timer commands that ask first when they would discard or cut short real
 * focus time. Returns the commands plus the dialog element to render.
 */
export function useGuardedTimer() {
  const { store, actions } = useTimer();
  const [pending, setPending] = useState<Confirmation | null>(null);
  const [shown, setShown] = useState<Confirmation | null>(null);
  if (pending && pending !== shown) setShown(pending);

  const reset = () => {
    const state = store.getState();
    const focused = elapsedMs(state, Date.now());
    if (state.phase === "focus" && isStarted(state) && focused >= MIN_PARTIAL_MS) {
      setPending({
        title: "Reset this focus session?",
        description: `${formatDuration(focused)} of focus will be discarded and not recorded. To keep it, end the session instead.`,
        confirm: "Reset",
        destructive: true,
        run: () => void actions.reset(),
      });
    } else {
      void actions.reset();
    }
  };

  const switchPhase = (phase: TimerPhase) => {
    const state = store.getState();
    if (state.phase === phase && !isStarted(state)) return;
    if (isFocusInProgress(state)) {
      const focused = elapsedMs(state, Date.now());
      setPending({
        title: "End this focus session?",
        description:
          focused >= MIN_PARTIAL_MS
            ? `${formatDuration(focused)} will be saved as a partial session.`
            : "Less than a minute has passed, so nothing will be recorded.",
        confirm: `Switch to ${PHASE_LABEL[phase].toLowerCase()}`,
        run: () => void actions.switchPhase(phase),
      });
    } else {
      void actions.switchPhase(phase);
    }
  };

  const dialog = (
    <AlertDialog
      open={pending !== null}
      onOpenChange={(open) => !open && setPending(null)}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{shown?.title}</AlertDialogTitle>
          <AlertDialogDescription>{shown?.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep going</AlertDialogCancel>
          <AlertDialogAction
            variant={shown?.destructive ? "destructive" : "default"}
            onClick={() => {
              shown?.run();
              setPending(null);
            }}
          >
            {shown?.confirm}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  return { reset, switchPhase, dialog, actions };
}

function IconAction({
  label,
  shortcut,
  onClick,
  disabled,
  children,
}: {
  label: string;
  shortcut: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="glass size-12 rounded-full text-muted-foreground hover:text-foreground [&_svg:not([class*='size-'])]:size-5"
          aria-label={label}
          aria-keyshortcuts={shortcut}
          onClick={onClick}
          disabled={disabled}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        {label} <span className="ml-1 opacity-60">{shortcut}</span>
      </TooltipContent>
    </Tooltip>
  );
}

export function primaryLabel(state: TimerState): string {
  if (state.status === "running") return "Pause";
  if (state.status === "paused") return "Resume";
  return state.phase === "focus"
    ? "Start focus"
    : `Start ${PHASE_LABEL[state.phase].toLowerCase()}`;
}

export function TimerControls({
  state,
  onReset,
  className,
}: {
  state: TimerState;
  onReset: () => void;
  className?: string;
}) {
  const { actions } = useTimer();
  const running = state.status === "running";
  const skipLabel = isFocusInProgress(state)
    ? "End session"
    : state.phase === "focus"
      ? "Skip to break"
      : "Skip break";

  return (
    <div className={cn("flex items-center justify-center gap-4", className)}>
      <IconAction
        label="Reset"
        shortcut="R"
        onClick={onReset}
        disabled={!isStarted(state)}
      >
        <RotateCcw />
      </IconAction>
      <motion.button
        type="button"
        onClick={() => void actions.toggle()}
        aria-keyshortcuts="Space"
        className={cn(
          "timer-primary relative inline-flex h-14 min-w-44 items-center justify-center gap-2.5 rounded-full px-7 text-[15px] font-semibold text-white outline-none",
          "focus-visible:ring-4 focus-visible:ring-ring/50",
        )}
        data-state={state.status}
        whileHover={{ y: -2 }}
        whileTap={{ scale: 0.96 }}
        transition={springs.snappy}
      >
        {running ? (
          <Pause className="size-5" fill="currentColor" />
        ) : (
          <Play className="size-5" fill="currentColor" />
        )}
        {primaryLabel(state)}
      </motion.button>
      <IconAction label={skipLabel} shortcut="S" onClick={() => void actions.skip()}>
        <SkipForward />
      </IconAction>
    </div>
  );
}
