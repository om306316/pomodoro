/**
 * Pure, timestamp-based timer engine. Nothing here reads the clock: every
 * transition receives `now` (epoch ms), so the same state can be replayed in
 * tests, recovered after a refresh or completed retroactively after the tab
 * was asleep. Remaining time is always derived from timestamps, never from a
 * decrementing counter.
 */

export type TimerPhase = "focus" | "short" | "long";
export type TimerMode = "pomodoro" | "custom";
export type TimerStatus = "idle" | "running" | "paused";

export const TIMER_PHASES: readonly TimerPhase[] = ["focus", "short", "long"];

/** Ending focus early records a partial session only after this much focus. */
export const MIN_PARTIAL_MS = 60_000;
/** An auto-started phase starts at the previous end if the end was noticed this soon. */
export const AUTO_START_GRACE_MS = 60_000;
/** How long an early-ended session can be undone before it is recorded. */
export const UNDO_WINDOW_MS = 8_000;
const MAX_OUTBOX = 100;
const MINUTE = 60_000;

export interface TimerConfig {
  focusMs: number;
  shortMs: number;
  longMs: number;
  longBreakInterval: number;
  autoStartBreaks: boolean;
  autoStartFocus: boolean;
}

export interface CategorySnapshot {
  path: string[];
  names: string[];
}

/** A finished focus period waiting to be written as a session record. */
export interface FinishedFocus {
  sessionId: string;
  mode: TimerMode;
  status: "completed" | "partial";
  categoryId: string | null;
  categoryPath: string[] | null;
  categoryNames: string[] | null;
  startedAt: number;
  endedAt: number;
  focusedMs: number;
  pausedMs: number;
  configuredMs: number;
  /** Not written before this time (gives "Undo" a window for early ends). */
  notBefore: number;
}

/** The most recent phase end, shown until the next phase starts. */
export interface Completion {
  phase: TimerPhase;
  outcome: "completed" | "partial" | "skipped";
  at: number;
  focusedMs: number;
  categoryId: string | null;
  sessionId: string | null;
  mode: TimerMode;
}

export interface TimerState {
  v: 1;
  mode: TimerMode;
  phase: TimerPhase;
  status: TimerStatus;
  /** Planned length of the current phase. */
  durationMs: number;
  /** Time run in closed segments (pauses excluded). */
  accumulatedMs: number;
  /** Start of the open segment while running. */
  segmentStartedAt: number | null;
  /** First start of the current phase. */
  startedAt: number | null;
  pausedAt: number | null;
  pausedMs: number;
  /** Session record id, generated when a focus phase starts. */
  sessionId: string | null;
  /** Selected category (any depth) for focus sessions. */
  categoryId: string | null;
  customMs: number;
  presetId: string | null;
  /** Completed Pomodoros since the last long break. */
  cycle: number;
  completion: Completion | null;
  outbox: FinishedFocus[];
  /** Incremented on every transition; orders writes from several tabs. */
  rev: number;
  updatedAt: number;
}

export type TimerEvent =
  | {
      type: "phase-complete";
      completion: Completion;
      next: TimerPhase;
      autoStarted: boolean;
      lateMs: number;
    }
  | { type: "ended-early"; completion: Completion; recorded: boolean };

export interface Transition {
  state: TimerState;
  events: TimerEvent[];
}

export interface TimerContext {
  config: TimerConfig;
  now: number;
  newId: () => string;
  /** Path + names of a category at the time a session ends (null if unknown). */
  snapshotCategory?: (categoryId: string) => CategorySnapshot | null;
}

const unchanged = (state: TimerState): Transition => ({ state, events: [] });

export function phaseDuration(
  phase: TimerPhase,
  mode: TimerMode,
  config: TimerConfig,
  customMs: number,
): number {
  if (phase === "short") return config.shortMs;
  if (phase === "long") return config.longMs;
  return mode === "custom" ? customMs : config.focusMs;
}

export function createTimer(config: TimerConfig, now: number): TimerState {
  return {
    v: 1,
    mode: "pomodoro",
    phase: "focus",
    status: "idle",
    durationMs: config.focusMs,
    accumulatedMs: 0,
    segmentStartedAt: null,
    startedAt: null,
    pausedAt: null,
    pausedMs: 0,
    sessionId: null,
    categoryId: null,
    customMs: 45 * MINUTE,
    presetId: null,
    cycle: 0,
    completion: null,
    outbox: [],
    rev: 0,
    updatedAt: now,
  };
}

/* ------------------------------------------------------------------------ */
/* Derived values                                                           */
/* ------------------------------------------------------------------------ */

export function elapsedMs(state: TimerState, now: number): number {
  const open =
    state.status === "running" && state.segmentStartedAt !== null
      ? Math.max(0, now - state.segmentStartedAt)
      : 0;
  return Math.min(state.durationMs, state.accumulatedMs + open);
}

export function remainingMs(state: TimerState, now: number): number {
  return Math.max(0, state.durationMs - elapsedMs(state, now));
}

/** Fraction of the phase that has elapsed, 0–1. */
export function progressOf(state: TimerState, now: number): number {
  return state.durationMs > 0 ? elapsedMs(state, now) / state.durationMs : 0;
}

/** When the running phase will end; null unless running. */
export function endsAt(state: TimerState): number | null {
  if (state.status !== "running" || state.segmentStartedAt === null) return null;
  return state.segmentStartedAt + (state.durationMs - state.accumulatedMs);
}

/** True once the current phase has been started (running or paused). */
export const isStarted = (state: TimerState) => state.status !== "idle";

/** Whether a focus session is in progress (its category / mode are locked). */
export const isFocusInProgress = (state: TimerState) =>
  state.phase === "focus" && state.status !== "idle";

/** The phase that follows the current one. `completedFocus` counts toward the long break. */
export function nextPhase(
  state: Pick<TimerState, "phase" | "mode" | "cycle">,
  config: TimerConfig,
): TimerPhase {
  if (state.phase !== "focus") return "focus";
  if (state.mode === "pomodoro" && state.cycle >= config.longBreakInterval) return "long";
  return "short";
}

/* ------------------------------------------------------------------------ */
/* Internal helpers                                                         */
/* ------------------------------------------------------------------------ */

function commit(prev: TimerState, next: TimerState, now: number): TimerState {
  return { ...next, rev: prev.rev + 1, updatedAt: now };
}

/** The idle state of `phase`, keeping cycle, category, mode and outbox. */
function idlePhase(
  state: TimerState,
  phase: TimerPhase,
  config: TimerConfig,
): TimerState {
  return {
    ...state,
    phase,
    status: "idle",
    durationMs: phaseDuration(phase, state.mode, config, state.customMs),
    accumulatedMs: 0,
    segmentStartedAt: null,
    startedAt: null,
    pausedAt: null,
    pausedMs: 0,
    sessionId: null,
  };
}

function startPhase(state: TimerState, at: number, ctx: TimerContext): TimerState {
  return {
    ...state,
    status: "running",
    accumulatedMs: 0,
    segmentStartedAt: at,
    startedAt: at,
    pausedAt: null,
    pausedMs: 0,
    sessionId: state.phase === "focus" ? ctx.newId() : null,
    completion: null,
  };
}

function pushOutbox(outbox: FinishedFocus[], record: FinishedFocus): FinishedFocus[] {
  const next = [...outbox.filter((r) => r.sessionId !== record.sessionId), record];
  return next.length > MAX_OUTBOX ? next.slice(next.length - MAX_OUTBOX) : next;
}

function focusRecord(
  state: TimerState,
  status: FinishedFocus["status"],
  endedAt: number,
  focusedMs: number,
  notBefore: number,
  ctx: TimerContext,
): FinishedFocus {
  const snapshot =
    state.categoryId && ctx.snapshotCategory
      ? ctx.snapshotCategory(state.categoryId)
      : null;
  return {
    sessionId: state.sessionId ?? ctx.newId(),
    mode: state.mode,
    status,
    categoryId: state.categoryId,
    categoryPath: snapshot?.path ?? null,
    categoryNames: snapshot?.names ?? null,
    startedAt: state.startedAt ?? endedAt - focusedMs,
    endedAt,
    focusedMs,
    pausedMs:
      state.pausedMs +
      (state.pausedAt !== null ? Math.max(0, endedAt - state.pausedAt) : 0),
    configuredMs: state.durationMs,
    notBefore,
  };
}

/** Leaving a long break (any way) starts a new Pomodoro cycle. */
const cycleAfterLeaving = (state: TimerState) =>
  state.phase === "long" ? 0 : state.cycle;

/* ------------------------------------------------------------------------ */
/* Transitions                                                              */
/* ------------------------------------------------------------------------ */

export function start(state: TimerState, ctx: TimerContext): Transition {
  if (state.status !== "idle") return unchanged(state);
  return { state: commit(state, startPhase(state, ctx.now, ctx), ctx.now), events: [] };
}

export function pause(state: TimerState, ctx: TimerContext): Transition {
  if (state.status !== "running" || state.segmentStartedAt === null)
    return unchanged(state);
  const due = endsAt(state);
  if (due !== null && ctx.now >= due) return tick(state, ctx);
  const next: TimerState = {
    ...state,
    status: "paused",
    accumulatedMs: elapsedMs(state, ctx.now),
    segmentStartedAt: null,
    pausedAt: ctx.now,
  };
  return { state: commit(state, next, ctx.now), events: [] };
}

export function resume(state: TimerState, ctx: TimerContext): Transition {
  if (state.status !== "paused") return unchanged(state);
  const next: TimerState = {
    ...state,
    status: "running",
    segmentStartedAt: ctx.now,
    pausedMs: state.pausedMs + Math.max(0, ctx.now - (state.pausedAt ?? ctx.now)),
    pausedAt: null,
  };
  return { state: commit(state, next, ctx.now), events: [] };
}

/** Abandons the current phase: back to its idle start, nothing is recorded. */
export function reset(state: TimerState, ctx: TimerContext): Transition {
  const next = { ...idlePhase(state, state.phase, ctx.config), completion: null };
  return { state: commit(state, next, ctx.now), events: [] };
}

/**
 * Ends the current phase now and moves to `target` (default: the next phase)
 * without starting it. A focus phase with at least a minute of focus becomes
 * a partial session; shorter ones are discarded.
 */
export function endEarly(
  state: TimerState,
  ctx: TimerContext,
  target?: TimerPhase,
): Transition {
  const due = endsAt(state);
  if (due !== null && ctx.now >= due) return tick(state, ctx);

  const focused = elapsedMs(state, ctx.now);
  const events: TimerEvent[] = [];
  let outbox = state.outbox;
  let completion: Completion | null = null;

  if (state.phase === "focus" && isStarted(state)) {
    const recorded = focused >= MIN_PARTIAL_MS;
    completion = {
      phase: "focus",
      outcome: recorded ? "partial" : "skipped",
      at: ctx.now,
      focusedMs: focused,
      categoryId: state.categoryId,
      sessionId: recorded ? state.sessionId : null,
      mode: state.mode,
    };
    if (recorded) {
      outbox = pushOutbox(
        outbox,
        focusRecord(state, "partial", ctx.now, focused, ctx.now + UNDO_WINDOW_MS, ctx),
      );
    }
    events.push({ type: "ended-early", completion, recorded });
  }

  const cycle = cycleAfterLeaving(state);
  const phase = target ?? nextPhase({ ...state, cycle }, ctx.config);
  const next: TimerState = {
    ...idlePhase({ ...state, cycle }, phase, ctx.config),
    outbox,
    completion,
  };
  return { state: commit(state, next, ctx.now), events };
}

/** Selects a phase (Focus / Short break / Long break tabs). */
export function switchPhase(
  state: TimerState,
  phase: TimerPhase,
  ctx: TimerContext,
): Transition {
  if (phase === state.phase && !isStarted(state)) return unchanged(state);
  return endEarly(state, ctx, phase);
}

/**
 * Completes the running phase if its end has passed. The phase ends at its
 * real end time (`endsAt`), not when the tab happened to wake up.
 */
export function tick(state: TimerState, ctx: TimerContext): Transition {
  let current = state;
  const events: TimerEvent[] = [];
  // At most a few chained phases can be due (auto-start within the grace window).
  for (let guard = 0; guard < 4; guard++) {
    const due = endsAt(current);
    if (due === null || ctx.now < due) break;

    const finished = current.phase;
    let outbox = current.outbox;
    let cycle = current.cycle;
    const completion: Completion = {
      phase: finished,
      outcome: "completed",
      at: due,
      focusedMs: current.durationMs,
      categoryId: finished === "focus" ? current.categoryId : null,
      sessionId: finished === "focus" ? current.sessionId : null,
      mode: current.mode,
    };

    if (finished === "focus") {
      outbox = pushOutbox(
        outbox,
        focusRecord(current, "completed", due, current.durationMs, due, ctx),
      );
      if (current.mode === "pomodoro") cycle += 1;
    } else {
      cycle = cycleAfterLeaving(current);
    }

    const after = { ...current, cycle, outbox };
    const target = nextPhase(after, ctx.config);
    let next: TimerState = { ...idlePhase(after, target, ctx.config), completion };

    const auto =
      finished === "focus" ? ctx.config.autoStartBreaks : ctx.config.autoStartFocus;
    const lateMs = ctx.now - due;
    if (auto) {
      const at = lateMs <= AUTO_START_GRACE_MS ? due : ctx.now;
      next = { ...startPhase(next, at, ctx), completion };
    }
    events.push({
      type: "phase-complete",
      completion,
      next: target,
      autoStarted: auto,
      lateMs,
    });
    current = commit(current, next, ctx.now);
  }
  return { state: current, events };
}

/* ------------------------------------------------------------------------ */
/* Configuration while idle                                                 */
/* ------------------------------------------------------------------------ */

/** Applies new settings to an idle phase; running phases keep their length. */
export function syncConfig(state: TimerState, ctx: TimerContext): Transition {
  if (isStarted(state)) return unchanged(state);
  const durationMs = phaseDuration(state.phase, state.mode, ctx.config, state.customMs);
  if (durationMs === state.durationMs) return unchanged(state);
  return { state: commit(state, { ...state, durationMs }, ctx.now), events: [] };
}

/** Pomodoro ↔ custom. Only before a focus session starts. */
export function setMode(
  state: TimerState,
  mode: TimerMode,
  ctx: TimerContext,
): Transition {
  if (state.mode === mode || isFocusInProgress(state)) return unchanged(state);
  const base: TimerState = {
    ...state,
    mode,
    presetId: mode === "custom" ? state.presetId : null,
  };
  const next = isStarted(state) ? base : idlePhase(base, state.phase, ctx.config);
  return { state: commit(state, next, ctx.now), events: [] };
}

export function setCustomDuration(
  state: TimerState,
  minutes: number,
  presetId: string | null,
  ctx: TimerContext,
): Transition {
  if (isFocusInProgress(state)) return unchanged(state);
  const customMs = Math.round(Math.min(240, Math.max(1, minutes))) * MINUTE;
  const base: TimerState = { ...state, mode: "custom", customMs, presetId };
  const next = isStarted(base) ? base : idlePhase(base, "focus", ctx.config);
  return { state: commit(state, next, ctx.now), events: [] };
}

export function setCategory(
  state: TimerState,
  categoryId: string | null,
  ctx: TimerContext,
): Transition {
  if (state.categoryId === categoryId || isFocusInProgress(state))
    return unchanged(state);
  return { state: commit(state, { ...state, categoryId }, ctx.now), events: [] };
}

export function dismissCompletion(state: TimerState, ctx: TimerContext): Transition {
  if (!state.completion) return unchanged(state);
  return { state: commit(state, { ...state, completion: null }, ctx.now), events: [] };
}

/* ------------------------------------------------------------------------ */
/* Outbox                                                                   */
/* ------------------------------------------------------------------------ */

/** Records that may be written now. */
export function dueRecords(state: TimerState, now: number): FinishedFocus[] {
  return state.outbox.filter((record) => record.notBefore <= now);
}

export function removeFromOutbox(
  state: TimerState,
  sessionIds: readonly string[],
  ctx: TimerContext,
): Transition {
  const ids = new Set(sessionIds);
  const outbox = state.outbox.filter((record) => !ids.has(record.sessionId));
  if (outbox.length === state.outbox.length) return unchanged(state);
  return { state: commit(state, { ...state, outbox }, ctx.now), events: [] };
}

/**
 * Undo for "end early": restores the pre-end state as paused (so no time
 * passes unnoticed) and withdraws the pending record if not yet written.
 */
export function undoEndEarly(
  state: TimerState,
  before: TimerState,
  ctx: TimerContext,
): Transition {
  const pendingId = state.completion?.sessionId;
  const stillPending = pendingId
    ? state.outbox.some((r) => r.sessionId === pendingId)
    : true;
  if (!stillPending) return unchanged(state);
  const outbox = pendingId
    ? state.outbox.filter((r) => r.sessionId !== pendingId)
    : state.outbox;
  const restored: TimerState =
    before.status === "running"
      ? {
          ...before,
          status: "paused",
          accumulatedMs: elapsedMs(before, state.updatedAt),
          segmentStartedAt: null,
          pausedAt: state.updatedAt,
        }
      : before;
  return {
    state: commit(state, { ...restored, outbox, completion: null }, ctx.now),
    events: [],
  };
}

/* ------------------------------------------------------------------------ */
/* Persistence                                                              */
/* ------------------------------------------------------------------------ */

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isNumOrNull = (v: unknown): v is number | null => v === null || isNum(v);
const isStrOrNull = (v: unknown): v is string | null =>
  v === null || typeof v === "string";
const isPhase = (v: unknown): v is TimerPhase =>
  v === "focus" || v === "short" || v === "long";
const isStrArrOrNull = (v: unknown): v is string[] | null =>
  v === null || (Array.isArray(v) && v.every((s) => typeof s === "string"));

function parseRecord(raw: unknown): FinishedFocus | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (
    typeof r.sessionId !== "string" ||
    (r.mode !== "pomodoro" && r.mode !== "custom") ||
    (r.status !== "completed" && r.status !== "partial") ||
    !isStrOrNull(r.categoryId) ||
    !isStrArrOrNull(r.categoryPath ?? null) ||
    !isStrArrOrNull(r.categoryNames ?? null) ||
    ![r.startedAt, r.endedAt, r.focusedMs, r.pausedMs, r.configuredMs, r.notBefore].every(
      isNum,
    )
  ) {
    return null;
  }
  return {
    sessionId: r.sessionId,
    mode: r.mode,
    status: r.status,
    categoryId: r.categoryId,
    categoryPath: (r.categoryPath as string[] | null) ?? null,
    categoryNames: (r.categoryNames as string[] | null) ?? null,
    startedAt: r.startedAt as number,
    endedAt: r.endedAt as number,
    focusedMs: r.focusedMs as number,
    pausedMs: r.pausedMs as number,
    configuredMs: r.configuredMs as number,
    notBefore: r.notBefore as number,
  };
}

function parseCompletion(raw: unknown): Completion | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Record<string, unknown>;
  if (
    !isPhase(c.phase) ||
    (c.outcome !== "completed" && c.outcome !== "partial" && c.outcome !== "skipped") ||
    !isNum(c.at) ||
    !isNum(c.focusedMs) ||
    !isStrOrNull(c.categoryId) ||
    !isStrOrNull(c.sessionId) ||
    (c.mode !== "pomodoro" && c.mode !== "custom")
  ) {
    return null;
  }
  return {
    phase: c.phase,
    outcome: c.outcome,
    at: c.at,
    focusedMs: c.focusedMs,
    categoryId: c.categoryId,
    sessionId: c.sessionId,
    mode: c.mode,
  };
}

/** Validates persisted state; anything malformed yields null (start fresh). */
export function parseTimerState(raw: unknown): TimerState | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Record<string, unknown>;
  if (
    s.v !== 1 ||
    (s.mode !== "pomodoro" && s.mode !== "custom") ||
    !isPhase(s.phase) ||
    (s.status !== "idle" && s.status !== "running" && s.status !== "paused") ||
    !isNum(s.durationMs) ||
    s.durationMs <= 0 ||
    !isNum(s.accumulatedMs) ||
    !isNumOrNull(s.segmentStartedAt) ||
    !isNumOrNull(s.startedAt) ||
    !isNumOrNull(s.pausedAt) ||
    !isNum(s.pausedMs) ||
    !isStrOrNull(s.sessionId) ||
    !isStrOrNull(s.categoryId) ||
    !isNum(s.customMs) ||
    !isStrOrNull(s.presetId) ||
    !isNum(s.cycle) ||
    !isNum(s.rev) ||
    !isNum(s.updatedAt) ||
    !Array.isArray(s.outbox)
  ) {
    return null;
  }
  if (s.status === "running" && s.segmentStartedAt === null) return null;
  return {
    v: 1,
    mode: s.mode,
    phase: s.phase,
    status: s.status,
    durationMs: s.durationMs,
    accumulatedMs: Math.max(0, Math.min(s.durationMs, s.accumulatedMs)),
    segmentStartedAt: s.segmentStartedAt,
    startedAt: s.startedAt,
    pausedAt: s.status === "paused" ? (s.pausedAt ?? (s.updatedAt as number)) : null,
    pausedMs: Math.max(0, s.pausedMs),
    sessionId: s.sessionId,
    categoryId: s.categoryId,
    customMs: Math.min(240, Math.max(1, Math.round(s.customMs / MINUTE))) * MINUTE,
    presetId: s.presetId,
    cycle: Math.max(0, Math.floor(s.cycle)),
    completion: parseCompletion(s.completion),
    outbox: s.outbox.map(parseRecord).filter((r): r is FinishedFocus => r !== null),
    rev: s.rev,
    updatedAt: s.updatedAt,
  };
}

/** Builds the engine configuration from user settings (minutes → ms). */
export function configFromSettings(timer: {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  longBreakInterval: number;
  autoStartBreaks: boolean;
  autoStartFocus: boolean;
}): TimerConfig {
  return {
    focusMs: timer.focusMinutes * MINUTE,
    shortMs: timer.shortBreakMinutes * MINUTE,
    longMs: timer.longBreakMinutes * MINUTE,
    longBreakInterval: timer.longBreakInterval,
    autoStartBreaks: timer.autoStartBreaks,
    autoStartFocus: timer.autoStartFocus,
  };
}
