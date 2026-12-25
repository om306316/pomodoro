import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { androidRequest } from "@/lib/android";
import { syncAndroidTimer } from "./android-timer";
import {
  pause,
  remainingMs,
  resume,
  setCustomDuration,
  start,
  tick,
  type TimerConfig,
} from "./engine";
import { TimerStore, randomId, timerStorageKey } from "./store";

const MIN = 60_000;
const CONFIG: TimerConfig = {
  focusMs: 25 * MIN,
  shortMs: 5 * MIN,
  longMs: 15 * MIN,
  longBreakInterval: 4,
  autoStartBreaks: false,
  autoStartFocus: false,
};
const T0 = Date.UTC(2026, 4, 4, 9, 0, 0);
vi.mock("@/lib/android", () => ({ androidRequest: vi.fn().mockResolvedValue("") }));

describe("TimerStore", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(T0);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("mirrors only timer state, with absolute deadlines and frozen paused times", async () => {
    const timer = new TimerStore("private-user", {
      config: { ...CONFIG, autoStartBreaks: true },
    });
    await timer.dispatch((state, ctx) =>
      setCustomDuration(state, 2, "private-preset", ctx),
    );
    await timer.dispatch(start);
    vi.setSystemTime(T0 + 30_000);
    const stop = syncAndroidTimer(timer, true);
    expect(androidRequest).toHaveBeenLastCalledWith({
      action: "timer",
      alerts: true,
      phase: "custom",
      status: "running",
      timeMs: T0 + 2 * MIN,
    });
    await timer.dispatch(pause);
    expect(androidRequest).toHaveBeenLastCalledWith({
      action: "timer",
      alerts: true,
      phase: "custom",
      status: "paused",
      timeMs: 90_000,
    });
    vi.setSystemTime(T0 + MIN);
    await timer.dispatch(resume);
    vi.setSystemTime(T0 + 150_000);
    await timer.dispatch(tick);
    expect(androidRequest).toHaveBeenLastCalledWith({
      action: "timer",
      alerts: true,
      phase: "short",
      status: "running",
      timeMs: T0 + 150_000 + 5 * MIN,
    });
    stop();
    await timer.dispatch(pause);
    expect(androidRequest).toHaveBeenCalledTimes(4);
  });

  it("persists every transition and restores a running timer after a reload", async () => {
    const tab = new TimerStore("u1", { config: CONFIG });
    await tab.dispatch(start);
    expect(localStorage.getItem(timerStorageKey("u1"))).toContain('"status":"running"');

    vi.setSystemTime(T0 + 10 * MIN);
    const reloaded = new TimerStore("u1", { config: CONFIG });
    expect(reloaded.getState().status).toBe("running");
    expect(remainingMs(reloaded.getState(), Date.now())).toBe(15 * MIN);
    const unsubscribe = syncAndroidTimer(reloaded, undefined);
    expect(androidRequest).toHaveBeenLastCalledWith({
      action: "timer",
      alerts: undefined,
      phase: "focus",
      status: "running",
      timeMs: T0 + 25 * MIN,
    });
    unsubscribe();
  });

  it("keeps users apart", async () => {
    await new TimerStore("u1", { config: CONFIG }).dispatch(start);
    expect(new TimerStore("u2", { config: CONFIG }).getState().status).toBe("idle");
  });

  it("syncs other tabs through storage events", async () => {
    const a = new TimerStore("u1", { config: CONFIG });
    const b = new TimerStore("u1", { config: CONFIG });
    const changed = vi.fn();
    const unsubscribe = b.subscribe(changed);
    await a.dispatch(start);
    window.dispatchEvent(new StorageEvent("storage", { key: timerStorageKey("u1") }));
    expect(changed).toHaveBeenCalled();
    expect(b.getState().status).toBe("running");
    unsubscribe();
  });

  it("completes a phase once even when several tabs notice the end", async () => {
    const a = new TimerStore("u1", { config: CONFIG });
    const b = new TimerStore("u1", { config: CONFIG });
    await a.dispatch(start);
    vi.setSystemTime(T0 + 26 * MIN);
    const eventsA = await a.dispatch(tick);
    // b has not received the storage event yet; it must still see a's completion.
    const eventsB = await b.dispatch(tick);
    expect(eventsA).toHaveLength(1);
    expect(eventsB).toHaveLength(0);
    expect(b.getState().outbox).toHaveLength(1);
  });

  it("builds a transition on the latest stored state, not a stale copy", async () => {
    const a = new TimerStore("u1", { config: CONFIG });
    const b = new TimerStore("u1", { config: CONFIG });
    await a.dispatch(start);
    vi.setSystemTime(T0 + 5 * MIN);
    await b.dispatch(pause);
    expect(b.getState().status).toBe("paused");
    expect(remainingMs(b.getState(), T0 + 30 * MIN)).toBe(20 * MIN);
  });

  it("falls back to a fresh timer when storage holds garbage", () => {
    localStorage.setItem(timerStorageKey("u1"), "{not json");
    expect(new TimerStore("u1", { config: CONFIG }).getState().status).toBe("idle");
  });

  it("delivers events only to listeners of the tab that made the transition", async () => {
    const a = new TimerStore("u1", { config: CONFIG });
    const b = new TimerStore("u1", { config: CONFIG });
    const onA = vi.fn();
    const onB = vi.fn();
    a.onEvents(onA);
    b.onEvents(onB);
    await a.dispatch(start);
    vi.setSystemTime(T0 + 25 * MIN);
    await a.dispatch(tick);
    expect(onA).toHaveBeenCalledTimes(1);
    expect(onB).not.toHaveBeenCalled();
  });

  it("generates Firestore-style ids", () => {
    const id = randomId();
    expect(id).toMatch(/^[A-Za-z0-9]{20}$/);
    expect(randomId()).not.toBe(id);
  });
});
