import { describe, expect, it } from "vitest";
import {
  AUTO_START_GRACE_MS,
  MIN_PARTIAL_MS,
  UNDO_WINDOW_MS,
  createTimer,
  dueRecords,
  elapsedMs,
  endEarly,
  endsAt,
  parseTimerState,
  pause,
  progressOf,
  remainingMs,
  removeFromOutbox,
  reset,
  resume,
  setCategory,
  setCustomDuration,
  setMode,
  start,
  switchPhase,
  syncConfig,
  tick,
  undoEndEarly,
  type TimerConfig,
  type TimerContext,
  type TimerState,
} from "./engine";

const MIN = 60_000;
const T0 = Date.UTC(2026, 4, 4, 9, 0, 0);

const CONFIG: TimerConfig = {
  focusMs: 25 * MIN,
  shortMs: 5 * MIN,
  longMs: 15 * MIN,
  longBreakInterval: 4,
  autoStartBreaks: false,
  autoStartFocus: false,
};

let ids = 0;
function ctx(now: number, config: Partial<TimerConfig> = {}): TimerContext {
  return {
    config: { ...CONFIG, ...config },
    now,
    newId: () => `s${++ids}`,
    snapshotCategory: (id) => ({ path: ["root", id], names: ["Root", id.toUpperCase()] }),
  };
}

function started(now = T0, config: Partial<TimerConfig> = {}): TimerState {
  return start(createTimer({ ...CONFIG, ...config }, now), ctx(now, config)).state;
}

describe("timer engine — timing", () => {
  it("derives remaining time from timestamps, not ticks", () => {
    const s = started();
    expect(remainingMs(s, T0)).toBe(25 * MIN);
    expect(remainingMs(s, T0 + 10 * MIN + 500)).toBe(15 * MIN - 500);
    expect(progressOf(s, T0 + 12.5 * MIN)).toBeCloseTo(0.5, 10);
    expect(endsAt(s)).toBe(T0 + 25 * MIN);
  });

  it("stays exact across a long background gap with no intermediate ticks", () => {
    const s = started();
    // e.g. a throttled tab or a sleeping laptop: no calls for 24 minutes
    expect(elapsedMs(s, T0 + 24 * MIN)).toBe(24 * MIN);
    expect(remainingMs(s, T0 + 24 * MIN + 59_999)).toBe(1);
  });

  it("excludes paused time exactly and accumulates over several pauses", () => {
    let s = started();
    s = pause(s, ctx(T0 + 5 * MIN)).state;
    expect(s.status).toBe("paused");
    expect(remainingMs(s, T0 + 60 * MIN)).toBe(20 * MIN);
    s = resume(s, ctx(T0 + 15 * MIN)).state;
    expect(remainingMs(s, T0 + 15 * MIN)).toBe(20 * MIN);
    s = pause(s, ctx(T0 + 20 * MIN)).state;
    s = resume(s, ctx(T0 + 22 * MIN)).state;
    expect(s.pausedMs).toBe(12 * MIN);
    expect(endsAt(s)).toBe(T0 + 22 * MIN + 15 * MIN);
  });

  it("ignores actions that do not apply to the current status", () => {
    const idle = createTimer(CONFIG, T0);
    expect(pause(idle, ctx(T0)).state).toBe(idle);
    expect(resume(idle, ctx(T0)).state).toBe(idle);
    const running = started();
    expect(start(running, ctx(T0 + 1)).state).toBe(running);
  });

  it("pausing after the end completes the phase instead", () => {
    const s = started();
    const { state, events } = pause(s, ctx(T0 + 26 * MIN));
    expect(state.phase).toBe("short");
    expect(events[0]?.type).toBe("phase-complete");
  });
});

describe("timer engine — completion", () => {
  it("completes at endsAt, not at the wake-up time, and queues a record", () => {
    const s = setCategory(createTimer(CONFIG, T0), "dsa", ctx(T0)).state;
    const run = start(s, ctx(T0)).state;
    const wake = T0 + 3 * 60 * MIN; // tab slept for three hours
    const { state, events } = tick(run, ctx(wake));
    expect(events).toHaveLength(1);
    const event = events[0];
    expect(event.type === "phase-complete" && event.completion.at).toBe(T0 + 25 * MIN);
    expect(event.type === "phase-complete" && event.lateMs).toBe(wake - (T0 + 25 * MIN));
    expect(state.phase).toBe("short");
    expect(state.status).toBe("idle");
    expect(state.cycle).toBe(1);
    expect(state.outbox).toHaveLength(1);
    expect(state.outbox[0]).toMatchObject({
      status: "completed",
      mode: "pomodoro",
      categoryId: "dsa",
      categoryPath: ["root", "dsa"],
      categoryNames: ["Root", "DSA"],
      startedAt: T0,
      endedAt: T0 + 25 * MIN,
      focusedMs: 25 * MIN,
      configuredMs: 25 * MIN,
      pausedMs: 0,
    });
    expect(dueRecords(state, wake)).toHaveLength(1);
  });

  it("does nothing before the end", () => {
    const s = started();
    expect(tick(s, ctx(T0 + 25 * MIN - 1)).state).toBe(s);
  });

  it("records paused time in the completed session", () => {
    let s = started();
    s = pause(s, ctx(T0 + 10 * MIN)).state;
    s = resume(s, ctx(T0 + 13 * MIN)).state;
    const { state } = tick(s, ctx(T0 + 28 * MIN));
    expect(state.outbox[0]).toMatchObject({
      endedAt: T0 + 28 * MIN,
      focusedMs: 25 * MIN,
      pausedMs: 3 * MIN,
    });
  });

  it("follows the Pomodoro cadence with a long break after every N focus sessions", () => {
    let s = createTimer(CONFIG, T0);
    let now = T0;
    const phases: string[] = [];
    for (let i = 0; i < 9; i++) {
      s = start(s, ctx(now)).state;
      now += s.durationMs;
      phases.push(s.phase);
      s = tick(s, ctx(now)).state;
    }
    expect(phases).toEqual([
      "focus",
      "short",
      "focus",
      "short",
      "focus",
      "short",
      "focus",
      "long",
      "focus",
    ]);
    expect(s.cycle).toBe(1);
    expect(s.outbox.filter((r) => r.status === "completed")).toHaveLength(5);
  });

  it("custom sessions take a short break and do not advance the cycle", () => {
    let s = setCustomDuration(createTimer(CONFIG, T0), 90, "deep-90", ctx(T0)).state;
    expect(s.mode).toBe("custom");
    expect(s.durationMs).toBe(90 * MIN);
    s = start(s, ctx(T0)).state;
    s = tick(s, ctx(T0 + 90 * MIN)).state;
    expect(s.phase).toBe("short");
    expect(s.cycle).toBe(0);
    expect(s.outbox[0]).toMatchObject({ mode: "custom", focusedMs: 90 * MIN });
    s = start(s, ctx(T0 + 91 * MIN)).state;
    s = tick(s, ctx(T0 + 96 * MIN)).state;
    expect(s.phase).toBe("focus");
    expect(s.durationMs).toBe(90 * MIN);
  });

  it("auto-starts the break at the real end when noticed promptly", () => {
    const s = started(T0, { autoStartBreaks: true });
    const now = T0 + 25 * MIN + 2_000;
    const { state, events } = tick(s, ctx(now, { autoStartBreaks: true }));
    expect(state.phase).toBe("short");
    expect(state.status).toBe("running");
    expect(state.startedAt).toBe(T0 + 25 * MIN);
    expect(remainingMs(state, now)).toBe(5 * MIN - 2_000);
    expect(events[0]).toMatchObject({ type: "phase-complete", autoStarted: true });
    expect(state.completion?.phase).toBe("focus");
  });

  it("auto-starts the break from now after a long absence instead of chaining phases", () => {
    const s = started(T0, { autoStartBreaks: true, autoStartFocus: true });
    const now = T0 + 25 * MIN + AUTO_START_GRACE_MS + 1;
    const { state, events } = tick(
      s,
      ctx(now, { autoStartBreaks: true, autoStartFocus: true }),
    );
    expect(events).toHaveLength(1);
    expect(state.phase).toBe("short");
    expect(state.startedAt).toBe(now);
  });

  it("chains phases due within the grace window", () => {
    const config = { autoStartBreaks: true, autoStartFocus: true, shortMs: 30_000 };
    const s = started(T0, config);
    const now = T0 + 25 * MIN + 45_000;
    const { state, events } = tick(s, ctx(now, config));
    expect(events.map((e) => e.type === "phase-complete" && e.completion.phase)).toEqual([
      "focus",
      "short",
    ]);
    expect(state.phase).toBe("focus");
    expect(state.startedAt).toBe(T0 + 25 * MIN + 30_000);
  });

  it("starting the next phase clears the completion and creates a new session id", () => {
    let s = started();
    const firstId = s.sessionId;
    s = tick(s, ctx(T0 + 25 * MIN)).state;
    expect(s.completion?.sessionId).toBe(firstId);
    s = start(s, ctx(T0 + 26 * MIN)).state;
    expect(s.completion).toBeNull();
    expect(s.sessionId).toBeNull(); // breaks are not recorded
    s = tick(s, ctx(T0 + 31 * MIN)).state;
    s = start(s, ctx(T0 + 32 * MIN)).state;
    expect(s.sessionId).not.toBe(firstId);
  });
});

describe("timer engine — ending early, reset and switching", () => {
  it("records a partial session after at least a minute of focus", () => {
    let s = started();
    s = pause(s, ctx(T0 + 8 * MIN)).state;
    const { state, events } = endEarly(s, ctx(T0 + 9 * MIN));
    expect(events[0]).toMatchObject({ type: "ended-early", recorded: true });
    expect(state.phase).toBe("short");
    expect(state.status).toBe("idle");
    expect(state.cycle).toBe(0);
    expect(state.outbox[0]).toMatchObject({
      status: "partial",
      focusedMs: 8 * MIN,
      endedAt: T0 + 9 * MIN,
      pausedMs: MIN,
      notBefore: T0 + 9 * MIN + UNDO_WINDOW_MS,
    });
    expect(dueRecords(state, T0 + 9 * MIN)).toHaveLength(0);
    expect(dueRecords(state, T0 + 9 * MIN + UNDO_WINDOW_MS)).toHaveLength(1);
  });

  it("discards focus shorter than a minute", () => {
    const s = started();
    const { state, events } = endEarly(s, ctx(T0 + MIN_PARTIAL_MS - 1));
    expect(events[0]).toMatchObject({ type: "ended-early", recorded: false });
    expect(state.outbox).toHaveLength(0);
  });

  it("undo restores the session as paused and withdraws the pending record", () => {
    const before = started();
    const ended = endEarly(before, ctx(T0 + 10 * MIN)).state;
    const { state } = undoEndEarly(ended, before, ctx(T0 + 10 * MIN + 3_000));
    expect(state.phase).toBe("focus");
    expect(state.status).toBe("paused");
    expect(state.sessionId).toBe(before.sessionId);
    expect(state.outbox).toHaveLength(0);
    expect(remainingMs(state, T0 + 11 * MIN)).toBe(15 * MIN);
    const resumed = resume(state, ctx(T0 + 12 * MIN)).state;
    expect(resumed.pausedMs).toBe(2 * MIN);
  });

  it("undo is refused once the record has been written", () => {
    const before = started();
    const ended = endEarly(before, ctx(T0 + 10 * MIN)).state;
    const written = removeFromOutbox(
      ended,
      [ended.outbox[0].sessionId],
      ctx(T0 + 10 * MIN + 9_000),
    ).state;
    expect(undoEndEarly(written, before, ctx(T0 + 10 * MIN + 9_500)).state).toBe(written);
  });

  it("reset abandons the phase without recording anything", () => {
    let s = started();
    s = reset(s, ctx(T0 + 20 * MIN)).state;
    expect(s).toMatchObject({
      phase: "focus",
      status: "idle",
      accumulatedMs: 0,
      outbox: [],
    });
    expect(remainingMs(s, T0 + 21 * MIN)).toBe(25 * MIN);
  });

  it("skipping a break starts a fresh cycle after a long break", () => {
    let s = createTimer(CONFIG, T0);
    let now = T0;
    for (let i = 0; i < 4; i++) {
      s = start(s, ctx(now)).state;
      now += 25 * MIN;
      s = tick(s, ctx(now)).state;
      if (i < 3) s = endEarly(s, ctx(now)).state; // skip the short breaks
    }
    expect(s.phase).toBe("long");
    expect(s.cycle).toBe(4);
    s = endEarly(s, ctx(now)).state;
    expect(s.phase).toBe("focus");
    expect(s.cycle).toBe(0);
  });

  it("switches phase explicitly, ending a running focus session", () => {
    let s = started();
    s = switchPhase(s, "long", ctx(T0 + 2 * MIN)).state;
    expect(s.phase).toBe("long");
    expect(s.durationMs).toBe(15 * MIN);
    expect(s.outbox[0]?.status).toBe("partial");
    expect(switchPhase(s, "long", ctx(T0 + 3 * MIN)).state).toBe(s);
  });
});

describe("timer engine — configuration", () => {
  it("applies new settings only to idle phases", () => {
    const idle = createTimer(CONFIG, T0);
    const synced = syncConfig(idle, ctx(T0, { focusMs: 50 * MIN })).state;
    expect(synced.durationMs).toBe(50 * MIN);
    const running = started();
    expect(syncConfig(running, ctx(T0, { focusMs: 50 * MIN })).state).toBe(running);
  });

  it("locks category and mode while a focus session is in progress", () => {
    const running = started();
    expect(setCategory(running, "x", ctx(T0)).state).toBe(running);
    expect(setMode(running, "custom", ctx(T0)).state).toBe(running);
    expect(setCustomDuration(running, 60, null, ctx(T0)).state).toBe(running);
  });

  it("switches between Pomodoro and custom durations while idle", () => {
    let s = createTimer(CONFIG, T0);
    s = setMode(s, "custom", ctx(T0)).state;
    expect(s.durationMs).toBe(45 * MIN);
    s = setCustomDuration(s, 60, null, ctx(T0)).state;
    expect(s.durationMs).toBe(60 * MIN);
    s = setMode(s, "pomodoro", ctx(T0)).state;
    expect(s.durationMs).toBe(25 * MIN);
    expect(setCustomDuration(s, 999, null, ctx(T0)).state.customMs).toBe(240 * MIN);
  });
});

describe("timer engine — persistence", () => {
  it("round-trips through JSON and recovers a running timer after a refresh", () => {
    const s = setCategory(started(), "dsa", ctx(T0)).state;
    const restored = parseTimerState(JSON.parse(JSON.stringify(s)));
    expect(restored).toEqual(s);
    expect(remainingMs(restored!, T0 + 7 * MIN)).toBe(18 * MIN);
  });

  it("completes retroactively when the page reopens after the end", () => {
    const s = started();
    const restored = parseTimerState(JSON.parse(JSON.stringify(s)))!;
    const { state, events } = tick(restored, ctx(T0 + 2 * 60 * MIN));
    expect(events[0]).toMatchObject({ type: "phase-complete" });
    expect(state.outbox[0].endedAt).toBe(T0 + 25 * MIN);
  });

  it("rejects malformed state and drops malformed outbox entries", () => {
    expect(parseTimerState(null)).toBeNull();
    expect(parseTimerState({ v: 2 })).toBeNull();
    expect(
      parseTimerState({ ...started(), status: "running", segmentStartedAt: null }),
    ).toBeNull();
    const withJunk = { ...started(), outbox: [{ sessionId: 1 }, null] };
    expect(parseTimerState(withJunk)?.outbox).toEqual([]);
  });
});
