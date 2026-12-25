import { androidRequest } from "@/lib/android";
import { endsAt, remainingMs } from "./engine";
import type { TimerStore } from "./store";

/** Mirror transitions, not ticks. Android renders the clock even if JS is suspended. */
export function syncAndroidTimer(store: TimerStore, alerts: boolean | undefined) {
  const sync = () => {
    const state = store.getState();
    void androidRequest({
      action: "timer",
      phase: state.phase === "focus" && state.mode === "custom" ? "custom" : state.phase,
      status: state.status,
      timeMs: endsAt(state) ?? remainingMs(state, Date.now()),
      alerts,
    }).catch((error: unknown) =>
      console.error("FocusFlow: could not sync the Android timer", error),
    );
  };
  sync();
  return store.subscribe(sync);
}
