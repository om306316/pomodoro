import { isSelectable, pathTo } from "@/features/categories/tree";
import type { Category } from "@/features/categories/types";
import { androidRequest, TIMER_CHANGED_EVENT } from "@/lib/android";
import {
  endsAt,
  pause,
  remainingMs,
  resume,
  type TimerContext,
  type TimerState,
} from "./engine";
import { randomId, type TimerStore } from "./store";

// A local, opaque account scope keeps native actions out of other users' timers.
function timerScope(uid: string) {
  const key = `focusflow.android.scope.${uid}`;
  try {
    const saved = localStorage.getItem(key);
    if (saved) return saved;
    const scope = randomId();
    localStorage.setItem(key, scope);
    return scope;
  } catch (error) {
    console.warn("FocusFlow: timer controls won't survive a reload", error);
    return randomId();
  }
}

function segment(state: TimerState) {
  return state.segmentStartedAt ?? state.pausedAt ?? 0;
}

export function createAndroidTimer(uid: string) {
  const scope = timerScope(uid);
  const key = (state: TimerState) => `${scope}:${state.phase}:${state.startedAt ?? 0}`;

  async function reconcile(state: TimerState, ctx: TimerContext) {
    const result = await androidRequest({ action: "timerActions", key: key(state) });
    const actions: unknown = JSON.parse(result);
    if (!Array.isArray(actions)) throw new Error("Invalid Android timer actions");
    for (const action of actions as unknown[]) {
      if (
        !action ||
        typeof action !== "object" ||
        !("segment" in action) ||
        !("status" in action) ||
        !("at" in action) ||
        typeof action.at !== "number" ||
        !Number.isSafeInteger(action.at)
      )
        throw new Error("Invalid Android timer action");
      // A previous replay may already have been saved before the WebView was destroyed.
      if (action.segment !== segment(state) || action.status !== state.status) continue;
      const due = endsAt(state);
      if (due !== null && action.at >= due) break;
      const transition = state.status === "running" ? pause : resume;
      state = transition(state, { ...ctx, now: action.at }).state;
    }
    return state;
  }

  function connect(
    store: TimerStore,
    alerts: boolean | undefined,
    categories?: ReadonlyMap<string, Category>,
  ) {
    const report = (error: unknown) =>
      console.error("FocusFlow: could not sync the Android timer", error);
    const sync = () => {
      const state = store.getState();
      const id = state.categoryId;
      const categoryNames =
        alerts !== false &&
        state.status !== "idle" &&
        id &&
        categories &&
        isSelectable(categories, id)
          ? pathTo(categories, id).map((category) => category.name)
          : undefined;
      void androidRequest({
        action: "timer",
        key: key(state),
        segment: segment(state),
        categoryNames,
        phase:
          state.phase === "focus" && state.mode === "custom" ? "custom" : state.phase,
        status: state.status,
        timeMs: endsAt(state) ?? remainingMs(state, Date.now()),
        alerts,
      }).catch(report);
    };
    const restore = () => {
      if (store.getState().status !== "idle")
        void store.dispatch((state) => ({ state, events: [] })).catch(report);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") restore();
    };
    const unsubscribe = store.subscribe(sync);
    window.addEventListener(TIMER_CHANGED_EVENT, restore);
    document.addEventListener("visibilitychange", onVisible);
    sync();
    restore();
    return () => {
      unsubscribe();
      window.removeEventListener(TIMER_CHANGED_EVENT, restore);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }
  return { reconcile, connect };
}
