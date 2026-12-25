import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Category } from "@/features/categories/types";
import { androidRequest, TIMER_CHANGED_EVENT } from "@/lib/android";
import { createAndroidTimer } from "./android-timer";
import {
  pause,
  remainingMs,
  resume,
  setCategory,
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
vi.mock("@/lib/android", () => ({
  androidRequest: vi.fn(),
  TIMER_CHANGED_EVENT: "timer-changed",
}));

describe("TimerStore", () => {
  beforeEach(() => {
    vi.mocked(androidRequest).mockReset().mockResolvedValue("[]");
    localStorage.clear();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(T0);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("mirrors only timer state, with absolute deadlines and frozen paused times", async () => {
    const android = createAndroidTimer("private-user");
    const timer = new TimerStore(
      "private-user",
      {
        config: { ...CONFIG, autoStartBreaks: true },
      },
      android.reconcile,
    );
    await timer.dispatch((state, ctx) =>
      setCustomDuration(state, 2, "private-preset", ctx),
    );
    const stop = android.connect(timer, true);
    await timer.dispatch(start);
    vi.setSystemTime(T0 + 30_000);
    expect(androidRequest).toHaveBeenLastCalledWith({
      action: "timer",
      key: expect.stringMatching(/^[a-zA-Z0-9]{20}:focus:\d+$/),
      segment: T0,
      alerts: true,
      phase: "custom",
      status: "running",
      timeMs: T0 + 2 * MIN,
    });
    await timer.dispatch(pause);
    expect(androidRequest).toHaveBeenLastCalledWith({
      action: "timer",
      key: expect.stringMatching(/^[a-zA-Z0-9]{20}:focus:\d+$/),
      segment: T0 + 30_000,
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
      key: expect.stringMatching(/^[a-zA-Z0-9]{20}:short:\d+$/),
      segment: T0 + 150_000,
      alerts: true,
      phase: "short",
      status: "running",
      timeMs: T0 + 150_000 + 5 * MIN,
    });
    stop();
    await timer.dispatch(pause);
    expect(
      vi.mocked(androidRequest).mock.calls.filter(([m]) => m.action === "timer"),
    ).toHaveLength(5);
  });

  it("projects only current category names on load, rename, break selection and removal", async () => {
    const root: Category = {
      id: "private-root",
      name: "Study",
      parentId: null,
      ancestorIds: [],
      isActive: true,
      description: "private notes",
      color: "#abcdef",
      icon: "book",
      order: 1,
      targetHours: null,
      targetPeriod: "day",
      createdAt: null,
      updatedAt: null,
      deletedAt: null,
    };
    const leaf = {
      ...root,
      id: "private-leaf",
      name: "Maths",
      parentId: root.id,
      ancestorIds: [root.id],
    };
    const categories = new Map([
      [root.id, root],
      [leaf.id, leaf],
    ]);
    const env = { config: { ...CONFIG, autoStartBreaks: true } };
    const timer = new TimerStore("u1", env);
    await timer.dispatch((state, ctx) => setCategory(state, leaf.id, ctx));
    await timer.dispatch(start);
    const restored = new TimerStore("u1", env);
    const android = createAndroidTimer("u1");
    const latest = () =>
      vi.mocked(androidRequest).mock.calls.findLast(([m]) => m.action === "timer")?.[0];
    const loading = android.connect(restored, true, new Map());
    expect(latest()?.action).toBe("timer");
    expect(JSON.stringify(latest())).not.toContain("private");
    loading();
    const loaded = android.connect(restored, true, categories);
    expect(latest()).toMatchObject({ categoryNames: ["Study", "Maths"] });
    expect(JSON.stringify(latest())).not.toContain("private");
    loaded();
    categories.set(leaf.id, { ...leaf, name: "Algebra" });
    const stop = android.connect(restored, true, categories);
    expect(latest()).toMatchObject({ categoryNames: ["Study", "Algebra"] });
    vi.setSystemTime(T0 + 25 * MIN);
    await restored.dispatch(tick);
    expect(latest()).toMatchObject({
      phase: "short",
      categoryNames: ["Study", "Algebra"],
    });
    await restored.dispatch(pause);
    await restored.dispatch((state, ctx) => setCategory(state, root.id, ctx));
    expect(latest()).toMatchObject({ status: "paused", categoryNames: ["Study"] });
    categories.set(root.id, { ...root, deletedAt: new Date() });
    await restored.dispatch(resume);
    expect(JSON.stringify(latest())).not.toContain("categoryNames");
    await restored.dispatch((state, ctx) => setCategory(state, null, ctx));
    expect(JSON.stringify(latest())).not.toContain("categoryNames");
    stop();
  });

  it("applies a shade pause before an overdue tick and replays resume once after recreation", async () => {
    const android = createAndroidTimer("u1");
    const timer = new TimerStore("u1", { config: CONFIG }, android.reconcile);
    const disconnect = android.connect(timer, true);
    await timer.dispatch(start);
    const message = vi.mocked(androidRequest).mock.lastCall?.[0];
    if (message?.action !== "timer") throw new Error("Missing timer snapshot");
    const actions = [{ status: "running", segment: T0, at: T0 + 5 * MIN }];
    vi.mocked(androidRequest).mockImplementation(async (request) =>
      request.action === "timerActions" && request.key === message.key
        ? JSON.stringify(actions)
        : "[]",
    );
    vi.setSystemTime(T0 + 30 * MIN);
    expect(await timer.dispatch(tick)).toEqual([]);
    expect(timer.getState().status).toBe("paused");
    expect(remainingMs(timer.getState(), Date.now())).toBe(20 * MIN);
    disconnect();

    actions.push({ status: "paused", segment: T0 + 5 * MIN, at: T0 + 31 * MIN });
    vi.setSystemTime(T0 + 32 * MIN);
    const restored = createAndroidTimer("u1");
    const next = new TimerStore("u1", { config: CONFIG }, restored.reconcile);
    await next.dispatch(tick);
    expect(remainingMs(next.getState(), Date.now())).toBe(19 * MIN);
    vi.setSystemTime(T0 + 51 * MIN);
    expect(await next.dispatch(tick)).toHaveLength(1);
    expect(next.getState().outbox).toMatchObject([
      {
        sessionId: timer.getState().sessionId,
        startedAt: T0,
        endedAt: T0 + 51 * MIN,
        pausedMs: 26 * MIN,
        focusedMs: 25 * MIN,
      },
    ]);
  });

  it("wakes an active WebView on a shade action and isolates other accounts", async () => {
    const android = createAndroidTimer("u1");
    const timer = new TimerStore("u1", { config: CONFIG }, android.reconcile);
    const disconnect = android.connect(timer, true);
    await timer.dispatch(start);
    const message = vi.mocked(androidRequest).mock.lastCall?.[0];
    if (message?.action !== "timer") throw new Error("Missing timer snapshot");
    vi.mocked(androidRequest).mockImplementation(async (request) =>
      request.action === "timerActions" && request.key === message.key
        ? JSON.stringify([{ status: "running", segment: T0, at: T0 + MIN }])
        : "[]",
    );
    const other = new TimerStore(
      "u2",
      { config: CONFIG },
      createAndroidTimer("u2").reconcile,
    );
    await other.dispatch(start);
    vi.setSystemTime(T0 + MIN);
    window.dispatchEvent(new Event(TIMER_CHANGED_EVENT));
    await vi.waitFor(() => expect(timer.getState().status).toBe("paused"));
    await other.dispatch(tick);
    expect(other.getState().status).toBe("running");
    disconnect();
  });

  it("persists every transition and restores a running timer after a reload", async () => {
    const tab = new TimerStore("u1", { config: CONFIG });
    await tab.dispatch(start);
    expect(localStorage.getItem(timerStorageKey("u1"))).toContain('"status":"running"');

    vi.setSystemTime(T0 + 10 * MIN);
    const reloaded = new TimerStore("u1", { config: CONFIG });
    expect(reloaded.getState().status).toBe("running");
    expect(remainingMs(reloaded.getState(), Date.now())).toBe(15 * MIN);
    const unsubscribe = createAndroidTimer("u1").connect(reloaded, undefined);
    expect(androidRequest).toHaveBeenLastCalledWith({
      action: "timer",
      key: expect.any(String),
      segment: T0,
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
