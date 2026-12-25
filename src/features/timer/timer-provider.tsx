"use client";

import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { playSound, unlockAudio } from "@/features/audio/chimes";
import { useUser } from "@/features/auth/auth-provider";
import { useCategories } from "@/features/categories/categories-provider";
import { showBrowserNotification } from "@/features/notifications/browser";
import { isSelectable, pathTo } from "@/features/categories/tree";
import { useSettings } from "@/features/settings/settings-provider";
import { recordTimerSession } from "@/features/sessions/repository";
import { isAndroid } from "@/lib/android";
import { formatDuration } from "@/lib/format";
import { requireFirebase } from "@/lib/firebase/client";
import { createAndroidTimer } from "./android-timer";
import { useTimerNow } from "./clock";
import * as engine from "./engine";
import { PHASE_LABEL, formatClock } from "./format";
import { flushOutbox } from "./outbox";
import { TimerStore, type TimerEventListener } from "./store";

/** A completion noticed later than this (tab asleep or closed) gets no sound. */
const LATE_MS = 90_000;
/** Longest wait for settings and categories before running completions anyway. */
const READY_FALLBACK_MS = 2_500;

export interface TimerActions {
  start: () => Promise<unknown>;
  pause: () => Promise<unknown>;
  resume: () => Promise<unknown>;
  /** Start, pause or resume depending on the current status. */
  toggle: () => Promise<unknown>;
  reset: () => Promise<unknown>;
  /** End the current phase now and move to the next one. */
  skip: () => Promise<unknown>;
  switchPhase: (phase: engine.TimerPhase) => Promise<unknown>;
  setMode: (mode: engine.TimerMode) => Promise<unknown>;
  setCustomDuration: (minutes: number, presetId?: string | null) => Promise<unknown>;
  setCategory: (categoryId: string | null) => Promise<unknown>;
  dismissCompletion: () => Promise<unknown>;
}

interface TimerContextValue {
  store: TimerStore;
  actions: TimerActions;
  config: engine.TimerConfig;
}

const TimerContext = createContext<TimerContextValue | null>(null);

function timeOfDay(at: number) {
  return new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

/**
 * The single timer runtime, mounted once in the authenticated layout. It owns
 * the per-user store, detects phase ends (timeouts plus wake-up checks, never
 * a counting interval), plays sounds, shows notifications and keeps the tab
 * title current. Pages only render state and call actions.
 */
export function TimerProvider({ children }: { children: ReactNode }) {
  const user = useUser();
  const { settings, loading: settingsLoading } = useSettings();
  const { byId, loading: categoriesLoading } = useCategories();

  const config = useMemo(
    () => engine.configFromSettings(settings.timer),
    [settings.timer],
  );
  const snapshotCategory = useCallback(
    (id: string): engine.CategorySnapshot | null => {
      const path = pathTo(byId, id);
      if (path.length === 0) return null;
      return { path: path.map((c) => c.id), names: path.map((c) => c.name) };
    },
    [byId],
  );

  const [android] = useState(() =>
    isAndroid ? createAndroidTimer(user.uid) : undefined,
  );
  const [store] = useState(
    () => new TimerStore(user.uid, { config, snapshotCategory }, android?.reconcile),
  );
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);

  const alerts = settingsLoading ? undefined : settings.notifications.browser;
  useEffect(() => android?.connect(store, alerts, byId), [android, store, alerts, byId]);

  useEffect(() => {
    store.setEnv({ config, snapshotCategory });
  }, [store, config, snapshotCategory]);

  // Settings changed: idle phases pick up the new durations.
  useEffect(() => {
    if (!settingsLoading) void store.dispatch(engine.syncConfig);
  }, [store, config, settingsLoading]);

  // A deleted or deactivated category can no longer be selected for new sessions.
  useEffect(() => {
    const id = state.categoryId;
    if (categoriesLoading || !id || engine.isFocusInProgress(state)) return;
    if (!isSelectable(byId, id)) {
      void store.dispatch((s, ctx) => engine.setCategory(s, null, ctx));
    }
  }, [store, state, byId, categoriesLoading]);

  const actions = useMemo<TimerActions>(
    () => ({
      start: () => store.dispatch(engine.start),
      pause: () => store.dispatch(engine.pause),
      resume: () => store.dispatch(engine.resume),
      toggle: () =>
        store.dispatch((s, ctx) =>
          s.status === "running"
            ? engine.pause(s, ctx)
            : s.status === "paused"
              ? engine.resume(s, ctx)
              : engine.start(s, ctx),
        ),
      reset: () => store.dispatch(engine.reset),
      skip: () => store.dispatch((s, ctx) => engine.endEarly(s, ctx)),
      switchPhase: (phase) =>
        store.dispatch((s, ctx) => engine.switchPhase(s, phase, ctx)),
      setMode: (mode) => store.dispatch((s, ctx) => engine.setMode(s, mode, ctx)),
      setCustomDuration: (minutes, presetId = null) =>
        store.dispatch((s, ctx) => engine.setCustomDuration(s, minutes, presetId, ctx)),
      setCategory: (categoryId) =>
        store.dispatch((s, ctx) => engine.setCategory(s, categoryId, ctx)),
      dismissCompletion: () => store.dispatch(engine.dismissCompletion),
    }),
    [store],
  );

  // Completions wait briefly for settings (auto-start) and categories (names).
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setWaited(true), READY_FALLBACK_MS);
    return () => window.clearTimeout(id);
  }, []);
  const ready = waited || (!settingsLoading && !categoriesLoading);

  // Persist focus records only after their undo window closes. The outbox
  // remains durable on failures, and the repository makes retries idempotent.
  // A record that can never be written stays queued without blocking others.
  const reportedRejections = useRef(new Set<string>());
  useEffect(() => {
    let cancelled = false;
    let retryTimer: number | null = null;

    const flush = async () => {
      const due = engine.dueRecords(store.getState(), Date.now());
      const { rejected, transientError } = await flushOutbox(
        due,
        (record) => recordTimerSession(requireFirebase().db, user.uid, record),
        (record) =>
          store.dispatch((current, ctx) =>
            engine.removeFromOutbox(current, [record.sessionId], ctx),
          ),
        () => cancelled,
      );
      for (const { record, error } of rejected) {
        if (reportedRejections.current.has(record.sessionId)) continue;
        reportedRejections.current.add(record.sessionId);
        console.error("FocusFlow: a focus session can't be saved as recorded", error);
        toast.error("A focus session couldn't be saved", {
          id: `session-rejected-${record.sessionId}`,
          duration: 20_000,
          description: `${
            error instanceof Error ? error.message : "It breaks a data rule."
          } It stays queued on this device and isn't counted in your stats.`,
        });
      }
      if (transientError) {
        console.error("FocusFlow: couldn't persist a focus session", transientError);
        toast.error("Focus session is still queued", {
          id: "session-write-error",
          description:
            transientError instanceof Error
              ? `${transientError.message} We'll retry automatically.`
              : "We'll retry automatically when the connection is available.",
        });
        if (!cancelled) retryTimer = window.setTimeout(() => void flush(), 15_000);
        return;
      }
      toast.dismiss("session-write-error");
      if (cancelled) return;

      const nextDue = store
        .getState()
        .outbox.map((record) => record.notBefore)
        .filter((at) => at > Date.now())
        .sort((a, b) => a - b)[0];
      if (nextDue !== undefined && !cancelled) {
        retryTimer = window.setTimeout(
          () => void flush(),
          Math.max(0, nextDue - Date.now()) + 25,
        );
      }
    };

    void flush();
    return () => {
      cancelled = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
    };
  }, [store, state.outbox, user.uid]);

  useEffect(() => {
    if (!ready) return;
    const check = () => {
      const due = engine.endsAt(store.getState());
      if (due !== null && Date.now() >= due) void store.dispatch(engine.tick);
    };
    check();
    if (state.status !== "running") return;
    const due = engine.endsAt(state) ?? Date.now();
    // A precise timeout for the end, plus a cheap check that catches the end
    // after the computer slept (timeouts do not advance during sleep).
    const timeout = window.setTimeout(check, Math.max(0, due - Date.now()) + 15);
    const interval = window.setInterval(check, 1000);
    const wake = () => check();
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("focus", wake);
    window.addEventListener("pageshow", wake);
    return () => {
      window.clearTimeout(timeout);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("focus", wake);
      window.removeEventListener("pageshow", wake);
    };
  }, [ready, state, store]);

  const latest = useRef({ settings, byId, actions });
  useEffect(() => {
    latest.current = { settings, byId, actions };
  });

  useEffect(() => {
    const handle: TimerEventListener = (events, before, after) => {
      const { settings: current, byId: categories, actions: act } = latest.current;
      const nameOf = (id: string | null) =>
        id ? (categories.get(id)?.name ?? null) : null;
      for (const event of events) {
        if (event.type === "phase-complete") {
          const { completion, next, autoStarted, lateMs } = event;
          const late = lateMs > LATE_MS;
          const { sound } = current;
          if (sound.enabled && !late) {
            playSound(
              completion.phase === "focus" ? sound.focusSound : sound.breakSound,
              sound.volume,
              sound.customSoundDataUrl,
            );
          }
          const when = late ? `Ended at ${timeOfDay(completion.at)}` : null;
          const nextLabel = PHASE_LABEL[next].toLowerCase();
          if (current.notifications.browser) {
            showBrowserNotification(
              completion.phase === "focus" ? "Focus session complete" : "Break complete",
              {
                body:
                  completion.phase === "focus"
                    ? `${formatDuration(completion.focusedMs)} focused${nameOf(completion.categoryId) ? ` · ${nameOf(completion.categoryId)}` : ""}`
                    : "Your break is complete.",
                tag: `focusflow-phase-${completion.at}`,
              },
            );
          }
          if (completion.phase === "focus") {
            toast.success("Focus session complete", {
              id: "timer-phase",
              description: [
                formatDuration(completion.focusedMs),
                nameOf(completion.categoryId),
                when,
                autoStarted ? `${PHASE_LABEL[next]} started` : null,
              ]
                .filter(Boolean)
                .join(" · "),
              action: autoStarted
                ? undefined
                : { label: `Start ${nextLabel}`, onClick: () => void act.start() },
            });
          } else {
            toast("Break complete", {
              id: "timer-phase",
              description: [when, autoStarted ? "Focus started" : "Ready when you are"]
                .filter(Boolean)
                .join(" · "),
              action: autoStarted
                ? undefined
                : { label: "Start focus", onClick: () => void act.start() },
            });
          }
        } else if (event.recorded) {
          toast("Session ended early", {
            id: "timer-phase",
            description: `${formatDuration(event.completion.focusedMs)} will be saved as a partial session.`,
            duration: engine.UNDO_WINDOW_MS,
            action: {
              label: "Undo",
              onClick: () =>
                void store.dispatch((s, ctx) =>
                  s.rev === after.rev
                    ? engine.undoEndEarly(s, before, ctx)
                    : { state: s, events: [] },
                ),
            },
          });
        } else {
          toast("Session discarded", {
            id: "timer-phase",
            description: "Less than a minute of focus isn’t recorded.",
          });
        }
      }
    };
    return store.onEvents(handle);
  }, [store]);

  // Autoplay policies: the audio context can only start from a user gesture.
  const soundEnabled = settings.sound.enabled;
  useEffect(() => {
    if (!soundEnabled) return;
    const unlock = () => {
      if (unlockAudio()) remove();
    };
    const remove = () => {
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("keydown", unlock, true);
    };
    window.addEventListener("pointerdown", unlock, true);
    window.addEventListener("keydown", unlock, true);
    return remove;
  }, [soundEnabled]);

  const value = useMemo(() => ({ store, actions, config }), [store, actions, config]);
  return (
    <TimerContext.Provider value={value}>
      <TimerTitle state={state} />
      {children}
    </TimerContext.Provider>
  );
}

const TITLE_PREFIX = /^(?:Paused · )?\d{1,2}(?::\d{2}){1,2} · [^—]+ — /;

/** Shows the countdown in the tab title while a phase is running or paused. */
function TimerTitle({ state }: { state: engine.TimerState }) {
  const now = useTimerNow(state);
  const pathname = usePathname();
  useEffect(() => {
    const base = document.title.replace(TITLE_PREFIX, "");
    if (state.status === "idle") {
      if (base !== document.title) document.title = base;
      return;
    }
    const clock = formatClock(engine.remainingMs(state, Math.max(now, Date.now())));
    const paused = state.status === "paused" ? "Paused · " : "";
    document.title = `${paused}${clock} · ${PHASE_LABEL[state.phase]} — ${base}`;
  }, [state, now, pathname]);
  return null;
}

export function useTimer(): TimerContextValue {
  const ctx = useContext(TimerContext);
  if (!ctx) throw new Error("useTimer must be used inside <TimerProvider>");
  return ctx;
}

/** Re-renders on timer transitions only (not every second). */
export function useTimerState(): engine.TimerState {
  const { store } = useTimer();
  return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}
