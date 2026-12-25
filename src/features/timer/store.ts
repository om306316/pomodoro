/**
 * Persisted, per-user timer store. The engine state lives in localStorage so
 * a refresh, a crash or a closed tab never loses the active timer, and every
 * open tab shows the same timer. Transitions run inside a Web Lock and always
 * start from the latest persisted state, so two tabs can never both complete
 * (and record) the same phase.
 */
import {
  createTimer,
  parseTimerState,
  type CategorySnapshot,
  type TimerConfig,
  type TimerContext,
  type TimerEvent,
  type TimerState,
  type Transition,
} from "./engine";

export const TIMER_STORAGE_PREFIX = "focusflow.timer.v1.";
export const timerStorageKey = (uid: string) => `${TIMER_STORAGE_PREFIX}${uid}`;

export interface TimerEnv {
  config: TimerConfig;
  snapshotCategory?: (categoryId: string) => CategorySnapshot | null;
}

export type TimerEventListener = (
  events: TimerEvent[],
  before: TimerState,
  after: TimerState,
) => void;

const ID_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

/** 20-character id in the same alphabet as Firestore auto ids. */
export function randomId(): string {
  const bytes = new Uint8Array(20);
  crypto.getRandomValues(bytes);
  let id = "";
  for (const byte of bytes) id += ID_CHARS[byte % ID_CHARS.length];
  return id;
}

export class TimerStore {
  private state: TimerState;
  private readonly key: string;
  private readonly lockName: string;
  private readonly listeners = new Set<() => void>();
  private readonly eventListeners = new Set<TimerEventListener>();
  private env: TimerEnv;

  constructor(
    uid: string,
    env: TimerEnv,
    private readonly reconcile?: (
      state: TimerState,
      ctx: TimerContext,
    ) => Promise<TimerState>,
  ) {
    this.key = timerStorageKey(uid);
    this.lockName = `focusflow-timer-${uid}`;
    this.env = env;
    this.state = this.read() ?? createTimer(env.config, Date.now());
  }

  getState = (): TimerState => this.state;

  setEnv(env: TimerEnv) {
    this.env = env;
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    if (this.listeners.size === 1) {
      window.addEventListener("storage", this.onStorage);
      document.addEventListener("visibilitychange", this.onVisible);
      // Storage events can be missed while the tab was frozen.
      this.refresh();
    }
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) {
        window.removeEventListener("storage", this.onStorage);
        document.removeEventListener("visibilitychange", this.onVisible);
      }
    };
  };

  /** Events are delivered only in the tab that performed the transition. */
  onEvents(listener: TimerEventListener) {
    this.eventListeners.add(listener);
    return () => {
      this.eventListeners.delete(listener);
    };
  }

  /** Applies a transition to the latest persisted state under a cross-tab lock. */
  async dispatch(
    transition: (state: TimerState, ctx: TimerContext) => Transition,
  ): Promise<TimerEvent[]> {
    const run = async () => {
      const stored = this.read();
      const current = stored && stored.rev >= this.state.rev ? stored : this.state;
      const ctx: TimerContext = {
        config: this.env.config,
        snapshotCategory: this.env.snapshotCategory,
        now: Date.now(),
        newId: randomId,
      };
      // Replay notification taps under the same lock, before a stale deadline can complete.
      const base =
        this.reconcile && current.status !== "idle"
          ? await this.reconcile(current, ctx)
          : current;
      const { state, events } = transition(base, ctx);
      if (state !== current) this.write(state);
      this.set(state);
      if (events.length > 0) {
        for (const listener of this.eventListeners) listener(events, base, state);
      }
      return events;
    };
    const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
    if (locks?.request) return await locks.request(this.lockName, run);
    return run();
  }

  private set(next: TimerState) {
    if (next === this.state) return;
    this.state = next;
    for (const listener of this.listeners) listener();
  }

  private read(): TimerState | null {
    try {
      const raw = window.localStorage.getItem(this.key);
      return raw ? parseTimerState(JSON.parse(raw)) : null;
    } catch {
      return null;
    }
  }

  private write(state: TimerState) {
    try {
      window.localStorage.setItem(this.key, JSON.stringify(state));
    } catch {
      // Storage full or blocked: the timer keeps working for this tab only.
    }
  }

  private refresh() {
    const stored = this.read();
    if (stored && stored.rev !== this.state.rev) this.set(stored);
  }

  private onStorage = (event: StorageEvent) => {
    if (event.key === this.key || event.key === null) this.refresh();
  };

  private onVisible = () => {
    if (document.visibilityState === "visible") this.refresh();
  };
}
