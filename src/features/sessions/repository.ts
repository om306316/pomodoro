import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  startAfter,
  Timestamp,
  updateDoc,
  type DocumentData,
  type Firestore,
  type FirestoreError,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { toDateKey, type DateKey } from "../../lib/dates";
import { parseSummary, type DailySummary } from "../stats/summaries";
import type { FinishedFocus } from "../timer/engine";
import type {
  SessionCorrection,
  SessionMode,
  SessionSource,
  SessionStatus,
  StudySession,
} from "./types";

export const SESSION_PAGE_SIZE = 50;
const MAX_SESSION_MS = 24 * 60 * 60 * 1000;

export class SessionDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SessionDataError";
  }
}

export function sessionsCollection(db: Firestore, uid: string) {
  return collection(db, "users", uid, "sessions");
}

export function sessionDocument(db: Firestore, uid: string, id: string) {
  return doc(sessionsCollection(db, uid), id);
}

export interface SessionCursor {
  document: QueryDocumentSnapshot<DocumentData>;
}

export interface SessionPage {
  sessions: StudySession[];
  cursor: SessionCursor | null;
  hasMore: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function isNullableString(value: unknown): value is string | null {
  return value === null || isString(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function readDate(value: unknown, field: string, id: string): Date {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date && Number.isFinite(value.getTime())) return value;
  throw new SessionDataError(`Session ${id} has an invalid ${field} timestamp.`);
}

function validDateKey(value: unknown): value is DateKey {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function parseSession(id: string, value: unknown): StudySession {
  if (!isRecord(value)) throw new SessionDataError(`Session ${id} is not an object.`);
  const data = value;
  const path = data.categoryPath;
  const names = data.categoryNames;
  if (
    !isString(data.userId) ||
    data.type !== "focus" ||
    !["pomodoro", "custom", "manual"].includes(String(data.mode)) ||
    !["completed", "partial"].includes(String(data.status)) ||
    !isNullableString(data.categoryId) ||
    !isNullableString(data.subcategoryId) ||
    !Array.isArray(path) ||
    !path.every(isString) ||
    !Array.isArray(names) ||
    !names.every(isString) ||
    path.length !== names.length ||
    !isFiniteNumber(data.focusedMs) ||
    !isFiniteNumber(data.configuredMs) ||
    !isFiniteNumber(data.pausedMs) ||
    !validDateKey(data.dateKey) ||
    !isString(data.notes) ||
    (data.source !== "timer" && data.source !== "manual")
  ) {
    throw new SessionDataError(`Session ${id} has invalid fields.`);
  }
  const startedAt = readDate(data.startedAt, "startedAt", id);
  const endedAt = readDate(data.endedAt, "endedAt", id);
  const createdAt = readDate(data.createdAt, "createdAt", id);
  const updatedAt = readDate(data.updatedAt, "updatedAt", id);
  const correctedAt =
    data.correctedAt === null ? null : readDate(data.correctedAt, "correctedAt", id);
  return {
    id,
    userId: data.userId,
    type: "focus",
    mode: data.mode as SessionMode,
    status: data.status as SessionStatus,
    categoryId: data.categoryId,
    subcategoryId: data.subcategoryId,
    categoryPath: path,
    categoryNames: names,
    startedAt,
    endedAt,
    focusedMs: data.focusedMs,
    configuredMs: data.configuredMs,
    pausedMs: data.pausedMs,
    dateKey: data.dateKey,
    notes: data.notes,
    source: data.source as SessionSource,
    createdAt,
    updatedAt,
    correctedAt,
  };
}

function dateMillis(value: Date, field: string): number {
  const result = value.getTime();
  if (!Number.isFinite(result))
    throw new SessionDataError(`${field} is not a valid date.`);
  return result;
}

function validateWindow(startedAt: Date, endedAt: Date, focusedMs: number) {
  const start = dateMillis(startedAt, "Start time");
  const end = dateMillis(endedAt, "End time");
  if (end < start) throw new SessionDataError("End time must be after start time.");
  if (end - start > MAX_SESSION_MS) {
    throw new SessionDataError("A focus session cannot span more than 24 hours.");
  }
  if (end > Date.now() + 10 * 60 * 1000) {
    throw new SessionDataError("End time cannot be more than 10 minutes in the future.");
  }
  if (!Number.isFinite(focusedMs) || focusedMs < 0 || focusedMs > end - start + 1000) {
    throw new SessionDataError("Focused time must fit inside the session time window.");
  }
}

function categoryFields(path: string[], names: string[]) {
  if (path.length > 4 || path.length !== names.length) {
    throw new SessionDataError("The category path is invalid.");
  }
  return {
    categoryId: path[0] ?? null,
    subcategoryId: path.length > 1 ? path[path.length - 1] : null,
    categoryPath: path,
    categoryNames: names,
  };
}

function blankSummary(dateKey: DateKey): DailySummary {
  return {
    dateKey,
    focusMs: 0,
    completedSessions: 0,
    completedPomodoros: 0,
    partialSessions: 0,
    byCategory: {},
    bySubcategory: {},
    byNode: {},
  };
}

function bumpMap(map: Record<string, number>, key: string, amount: number) {
  const next = Math.max(0, (map[key] ?? 0) + amount);
  if (next === 0) delete map[key];
  else map[key] = next;
}

/** Adjusts a daily aggregate once, using the session's immutable historical path. */
export function applySessionDelta(
  summary: DailySummary,
  session: Pick<
    StudySession,
    "dateKey" | "focusedMs" | "status" | "mode" | "categoryPath"
  >,
  direction: 1 | -1,
): DailySummary {
  const next: DailySummary = {
    ...summary,
    byCategory: { ...summary.byCategory },
    bySubcategory: { ...summary.bySubcategory },
    byNode: { ...summary.byNode },
  };
  const amount = direction * session.focusedMs;
  next.focusMs = Math.max(0, next.focusMs + amount);
  if (session.status === "completed") {
    next.completedSessions = Math.max(0, next.completedSessions + direction);
    if (session.mode === "pomodoro") {
      next.completedPomodoros = Math.max(0, next.completedPomodoros + direction);
    }
  } else {
    next.partialSessions = Math.max(0, next.partialSessions + direction);
  }
  bumpMap(next.byCategory, session.categoryPath[0] ?? "_none", amount);
  if (session.categoryPath.length > 1) {
    bumpMap(next.bySubcategory, session.categoryPath.at(-1)!, amount);
  }
  for (const nodeId of session.categoryPath) bumpMap(next.byNode, nodeId, amount);
  return next;
}

export function summarizeSessions(
  dateKey: DateKey,
  sessions: readonly StudySession[],
): DailySummary {
  return sessions.reduce(
    (summary, session) => applySessionDelta(summary, session, 1),
    blankSummary(dateKey),
  );
}

function summaryIsEmpty(summary: DailySummary) {
  return (
    summary.focusMs === 0 &&
    summary.completedSessions === 0 &&
    summary.completedPomodoros === 0 &&
    summary.partialSessions === 0 &&
    Object.keys(summary.byCategory).length === 0 &&
    Object.keys(summary.bySubcategory).length === 0 &&
    Object.keys(summary.byNode).length === 0
  );
}

function summarySignature(data: DocumentData | undefined, dateKey: DateKey) {
  const summary = data ? parseSummary(dateKey, data) : blankSummary(dateKey);
  const sortMap = (map: Record<string, number>) =>
    Object.fromEntries(Object.entries(map).sort(([a], [b]) => a.localeCompare(b)));
  return JSON.stringify({
    focusMs: summary.focusMs,
    completedSessions: summary.completedSessions,
    completedPomodoros: summary.completedPomodoros,
    partialSessions: summary.partialSessions,
    byCategory: sortMap(summary.byCategory),
    bySubcategory: sortMap(summary.bySubcategory),
    byNode: sortMap(summary.byNode),
  });
}

function summaryRef(db: Firestore, uid: string, dateKey: DateKey) {
  return doc(db, "users", uid, "dailySummaries", dateKey);
}

function summaryData(summary: DailySummary) {
  return { ...summary, updatedAt: serverTimestamp() };
}

function adjustSummaryFromSnapshot(
  dateKey: DateKey,
  data: DocumentData | undefined,
  session: StudySession,
  direction: 1 | -1,
) {
  const base = data ? parseSummary(dateKey, data) : blankSummary(dateKey);
  return applySessionDelta(base, session, direction);
}

function timerRecord(uid: string, record: FinishedFocus): StudySession {
  const category = categoryFields(record.categoryPath ?? [], record.categoryNames ?? []);
  const startedAt = new Date(record.startedAt);
  const endedAt = new Date(record.endedAt);
  return {
    id: record.sessionId,
    userId: uid,
    type: "focus",
    mode: record.mode,
    status: record.status,
    ...category,
    startedAt,
    endedAt,
    focusedMs: record.focusedMs,
    configuredMs: record.configuredMs,
    pausedMs: record.pausedMs,
    dateKey: toDateKey(startedAt),
    notes: "",
    source: "timer",
    createdAt: new Date(record.endedAt),
    updatedAt: new Date(record.endedAt),
    correctedAt: null,
  };
}

function sessionFields(session: StudySession) {
  return {
    userId: session.userId,
    type: session.type,
    mode: session.mode,
    status: session.status,
    categoryId: session.categoryId,
    subcategoryId: session.subcategoryId,
    categoryPath: session.categoryPath,
    categoryNames: session.categoryNames,
    startedAt: Timestamp.fromDate(session.startedAt),
    endedAt: Timestamp.fromDate(session.endedAt),
    focusedMs: session.focusedMs,
    configuredMs: session.configuredMs,
    pausedMs: session.pausedMs,
    dateKey: session.dateKey,
    notes: session.notes,
    source: session.source,
  };
}

/** Idempotent outbox write: retries never add the same session twice. */
export async function recordTimerSession(
  db: Firestore,
  uid: string,
  record: FinishedFocus,
): Promise<boolean> {
  const session = timerRecord(uid, record);
  const sessionRef = sessionDocument(db, uid, session.id);
  const dayRef = summaryRef(db, uid, session.dateKey);
  validateWindow(session.startedAt, session.endedAt, session.focusedMs);
  return runTransaction(db, async (transaction) => {
    const existing = await transaction.get(sessionRef);
    if (existing.exists()) return false;
    const summarySnapshot = await transaction.get(dayRef);
    const previous = summarySnapshot.exists() ? summarySnapshot.data() : undefined;
    const nextSummary = adjustSummaryFromSnapshot(session.dateKey, previous, session, 1);
    transaction.set(sessionRef, {
      ...sessionFields(session),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      correctedAt: null,
    });
    transaction.set(dayRef, summaryData(nextSummary));
    return true;
  });
}

export interface ManualSessionInput {
  startedAt: Date;
  endedAt: Date;
  focusedMs: number;
  categoryPath: string[];
  categoryNames: string[];
  notes: string;
}

export async function createManualSession(
  db: Firestore,
  uid: string,
  input: ManualSessionInput,
): Promise<string> {
  validateWindow(input.startedAt, input.endedAt, input.focusedMs);
  if (input.focusedMs <= 0) {
    throw new SessionDataError("A manually added session needs positive focus time.");
  }
  if (input.notes.length > 2000)
    throw new SessionDataError("Notes are limited to 2,000 characters.");
  const id = doc(sessionsCollection(db, uid)).id;
  const dateKey = toDateKey(input.startedAt);
  const session: StudySession = {
    id,
    userId: uid,
    type: "focus",
    mode: "manual",
    status: "completed",
    ...categoryFields(input.categoryPath, input.categoryNames),
    startedAt: input.startedAt,
    endedAt: input.endedAt,
    focusedMs: input.focusedMs,
    configuredMs: input.focusedMs,
    pausedMs: 0,
    dateKey,
    notes: input.notes,
    source: "manual",
    createdAt: new Date(),
    updatedAt: new Date(),
    correctedAt: null,
  };
  const dayRef = summaryRef(db, uid, dateKey);
  await runTransaction(db, async (transaction) => {
    const daySnapshot = await transaction.get(dayRef);
    const nextSummary = adjustSummaryFromSnapshot(
      dateKey,
      daySnapshot.exists() ? daySnapshot.data() : undefined,
      session,
      1,
    );
    transaction.set(sessionDocument(db, uid, id), {
      ...sessionFields(session),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      correctedAt: null,
    });
    transaction.set(dayRef, summaryData(nextSummary));
  });
  return id;
}

export async function updateSessionNotes(
  db: Firestore,
  uid: string,
  id: string,
  notes: string,
): Promise<void> {
  if (notes.length > 2000)
    throw new SessionDataError("Notes are limited to 2,000 characters.");
  await updateDoc(sessionDocument(db, uid, id), {
    notes,
    updatedAt: serverTimestamp(),
  });
}

/**
 * Applies a correction to the stored session. Totals are adjusted from the
 * record read inside the transaction (not the caller's possibly stale copy),
 * so concurrent edits from another tab or device cannot drift the summaries.
 */
export async function correctSession(
  db: Firestore,
  uid: string,
  current: Pick<StudySession, "id">,
  correction: SessionCorrection,
): Promise<void> {
  validateWindow(correction.startedAt, correction.endedAt, correction.focusedMs);
  if (correction.notes.length > 2000) {
    throw new SessionDataError("Notes are limited to 2,000 characters.");
  }
  const category = categoryFields(correction.categoryPath, correction.categoryNames);
  const sessionRef = sessionDocument(db, uid, current.id);
  await runTransaction(db, async (transaction) => {
    const sessionSnapshot = await transaction.get(sessionRef);
    if (!sessionSnapshot.exists())
      throw new SessionDataError("This session no longer exists.");
    const stored = parseSession(current.id, sessionSnapshot.data());
    const corrected: StudySession = {
      ...stored,
      ...category,
      startedAt: correction.startedAt,
      endedAt: correction.endedAt,
      focusedMs: correction.focusedMs,
      status: correction.status,
      dateKey: toDateKey(correction.startedAt),
      notes: correction.notes,
      updatedAt: new Date(),
      correctedAt: new Date(),
    };
    const sameDay = stored.dateKey === corrected.dateKey;
    const oldDaySnapshot = await transaction.get(summaryRef(db, uid, stored.dateKey));
    const newDaySnapshot = sameDay
      ? oldDaySnapshot
      : await transaction.get(summaryRef(db, uid, corrected.dateKey));
    const summaries = new Map<DateKey, DailySummary>();
    const oldBase = oldDaySnapshot.exists()
      ? parseSummary(stored.dateKey, oldDaySnapshot.data())
      : blankSummary(stored.dateKey);
    summaries.set(stored.dateKey, applySessionDelta(oldBase, stored, -1));
    const newBase = sameDay
      ? summaries.get(corrected.dateKey)!
      : newDaySnapshot.exists()
        ? parseSummary(corrected.dateKey, newDaySnapshot.data())
        : blankSummary(corrected.dateKey);
    summaries.set(corrected.dateKey, applySessionDelta(newBase, corrected, 1));
    transaction.update(sessionRef, {
      ...sessionFields(corrected),
      correctedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    for (const [dateKey, summary] of summaries) {
      const ref = summaryRef(db, uid, dateKey);
      if (summaryIsEmpty(summary)) transaction.delete(ref);
      else transaction.set(ref, summaryData(summary));
    }
  });
}

export async function deleteSession(
  db: Firestore,
  uid: string,
  id: string,
): Promise<void> {
  await runTransaction(db, async (transaction) => {
    const sessionRef = sessionDocument(db, uid, id);
    const sessionSnapshot = await transaction.get(sessionRef);
    if (!sessionSnapshot.exists())
      throw new SessionDataError("This session no longer exists.");
    const session = parseSession(id, sessionSnapshot.data());
    const dayRef = summaryRef(db, uid, session.dateKey);
    const daySnapshot = await transaction.get(dayRef);
    const summary = adjustSummaryFromSnapshot(
      session.dateKey,
      daySnapshot.exists() ? daySnapshot.data() : undefined,
      session,
      -1,
    );
    transaction.delete(sessionRef);
    if (summaryIsEmpty(summary)) transaction.delete(dayRef);
    else transaction.set(dayRef, summaryData(summary));
  });
}

export function subscribeLatestSessions(
  db: Firestore,
  uid: string,
  onData: (
    sessions: StudySession[],
    cursor: SessionCursor | null,
    hasMore: boolean,
  ) => void,
  onError: (error: FirestoreError | Error) => void,
) {
  const firstPage = query(
    sessionsCollection(db, uid),
    orderBy("startedAt", "desc"),
    limit(SESSION_PAGE_SIZE),
  );
  return onSnapshot(
    firstPage,
    (snapshot) => {
      try {
        const sessions = snapshot.docs.map((item) =>
          parseSession(item.id, item.data({ serverTimestamps: "estimate" })),
        );
        const last = snapshot.docs.at(-1);
        onData(
          sessions,
          last ? { document: last } : null,
          snapshot.size === SESSION_PAGE_SIZE,
        );
      } catch (error) {
        onError(error instanceof Error ? error : new Error(String(error)));
      }
    },
    onError,
  );
}

export async function loadOlderSessions(
  db: Firestore,
  uid: string,
  cursor: SessionCursor,
): Promise<SessionPage> {
  const olderPage = query(
    sessionsCollection(db, uid),
    orderBy("startedAt", "desc"),
    startAfter(cursor.document),
    limit(SESSION_PAGE_SIZE),
  );
  const snapshot = await getDocs(olderPage);
  const sessions = snapshot.docs.map((item) =>
    parseSession(item.id, item.data({ serverTimestamps: "estimate" })),
  );
  const last = snapshot.docs.at(-1);
  return {
    sessions,
    cursor: last ? { document: last } : null,
    hasMore: snapshot.size === SESSION_PAGE_SIZE,
  };
}

/** Recomputes each affected day from session records, preserving historic paths. */
export async function rebuildDailySummaries(db: Firestore, uid: string): Promise<number> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const [summarySnapshot, sessionSnapshot] = await Promise.all([
      getDocs(collection(db, "users", uid, "dailySummaries")),
      getDocs(sessionsCollection(db, uid)),
    ]);
    const beforeByDay = new Map(
      summarySnapshot.docs.map((item) => [item.id, item.data()]),
    );
    const sessionsByDay = new Map<DateKey, StudySession[]>();
    for (const item of sessionSnapshot.docs) {
      const session = parseSession(item.id, item.data());
      const list = sessionsByDay.get(session.dateKey) ?? [];
      list.push(session);
      sessionsByDay.set(session.dateKey, list);
    }
    const days = new Set<DateKey>([...sessionsByDay.keys(), ...beforeByDay.keys()]);

    try {
      for (const dateKey of days) {
        if (!validDateKey(dateKey)) {
          throw new SessionDataError(`Cannot rebuild invalid summary date "${dateKey}".`);
        }
        const ref = summaryRef(db, uid, dateKey);
        const expected = summarizeSessions(dateKey, sessionsByDay.get(dateKey) ?? []);
        const before = summarySignature(beforeByDay.get(dateKey), dateKey);
        await runTransaction(db, async (transaction) => {
          const current = await transaction.get(ref);
          const currentData = current.exists() ? current.data() : undefined;
          if (summarySignature(currentData, dateKey) !== before) {
            throw new ConcurrentStatisticsWrite();
          }
          if (summaryIsEmpty(expected)) transaction.delete(ref);
          else transaction.set(ref, summaryData(expected));
        });
      }
      return days.size;
    } catch (error) {
      if (!(error instanceof ConcurrentStatisticsWrite)) throw error;
      if (attempt === 2) {
        throw new SessionDataError(
          "Sessions changed while statistics were rebuilding. Please try again.",
        );
      }
    }
  }
  throw new SessionDataError("Statistics could not be rebuilt.");
}

class ConcurrentStatisticsWrite extends Error {}
