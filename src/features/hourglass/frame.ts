import { progressOf, type TimerState } from "@/features/timer/engine";

export type SandTone = "focus" | "break";

/** What the hourglass shows at an instant; derived from the timer, never owned by it. */
export interface HourglassFrame {
  /** Elapsed fraction of the phase (1 = all sand below). */
  progress: number;
  /** Sand is falling (the phase is running). */
  flowing: boolean;
  tone: SandTone;
  /** The previous phase ran to the end and the next one has not started yet. */
  settled: boolean;
}

const toneOf = (phase: TimerState["phase"]): SandTone =>
  phase === "focus" ? "focus" : "break";

export function hourglassFrame(state: TimerState, now: number): HourglassFrame {
  if (state.status === "idle") {
    const done = state.completion;
    if (done && done.outcome === "completed") {
      return { progress: 1, flowing: false, tone: toneOf(done.phase), settled: true };
    }
    return { progress: 0, flowing: false, tone: toneOf(state.phase), settled: false };
  }
  return {
    progress: progressOf(state, now),
    flowing: state.status === "running",
    tone: toneOf(state.phase),
    settled: false,
  };
}
