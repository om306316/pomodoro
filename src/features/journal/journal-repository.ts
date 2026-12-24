import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  type Firestore,
} from "firebase/firestore";
import { fromDateKey, toDateKey, type DateKey } from "@/lib/dates";

export const JOURNAL_ENTRY_LIMIT = 4000;
/** Newest entries kept live for the list; older days are looked up one by one. */
export const RECENT_JOURNAL_ENTRIES = 180;

export interface JournalFields {
  learned: string;
  accomplished: string;
  tomorrow: string;
}

export interface JournalEntry extends JournalFields {
  dateKey: DateKey;
  createdAt: Date;
  updatedAt: Date;
}

export class JournalDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "JournalDataError";
  }
}

export function isValidJournalDateKey(value: string): value is DateKey {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && toDateKey(fromDateKey(value)) === value;
}

export function validateJournalFields(dateKey: string, fields: JournalFields) {
  if (!isValidJournalDateKey(dateKey)) {
    throw new JournalDataError("Choose a valid journal date.");
  }
  if (
    [fields.learned, fields.accomplished, fields.tomorrow].some(
      (value) => typeof value !== "string" || value.length > JOURNAL_ENTRY_LIMIT,
    )
  ) {
    throw new JournalDataError(
      `Each journal field must be ${JOURNAL_ENTRY_LIMIT} characters or fewer.`,
    );
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readDate(value: unknown, field: string, dateKey: string): Date {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date && Number.isFinite(value.getTime())) return value;
  throw new JournalDataError(
    `Journal entry ${dateKey} has an invalid ${field} timestamp.`,
  );
}

export function parseJournalEntry(id: string, value: unknown): JournalEntry {
  if (!isRecord(value))
    throw new JournalDataError(`Journal entry ${id} is not an object.`);
  if (
    !isValidJournalDateKey(id) ||
    value.dateKey !== id ||
    typeof value.learned !== "string" ||
    value.learned.length > JOURNAL_ENTRY_LIMIT ||
    typeof value.accomplished !== "string" ||
    value.accomplished.length > JOURNAL_ENTRY_LIMIT ||
    typeof value.tomorrow !== "string" ||
    value.tomorrow.length > JOURNAL_ENTRY_LIMIT
  ) {
    throw new JournalDataError(`Journal entry ${id} has invalid fields.`);
  }
  return {
    dateKey: id,
    learned: value.learned,
    accomplished: value.accomplished,
    tomorrow: value.tomorrow,
    createdAt: readDate(value.createdAt, "createdAt", id),
    updatedAt: readDate(value.updatedAt, "updatedAt", id),
  };
}

export function subscribeJournalEntries(
  db: Firestore,
  uid: string,
  onEntries: (entries: JournalEntry[]) => void,
  onError: (error: Error) => void,
) {
  const entries = query(
    collection(db, "users", uid, "journal"),
    orderBy("dateKey", "desc"),
    limit(RECENT_JOURNAL_ENTRIES),
  );
  return onSnapshot(
    entries,
    (snapshot) => {
      try {
        onEntries(
          snapshot.docs.map((entry) =>
            parseJournalEntry(entry.id, entry.data({ serverTimestamps: "estimate" })),
          ),
        );
      } catch (error) {
        onError(
          error instanceof Error ? error : new Error("Journal data could not be read."),
        );
      }
    },
    onError,
  );
}

/** Live view of one day's entry (null when that day has none). */
export function subscribeJournalEntry(
  db: Firestore,
  uid: string,
  dateKey: DateKey,
  onEntry: (entry: JournalEntry | null) => void,
  onError: (error: Error) => void,
) {
  return onSnapshot(
    doc(db, "users", uid, "journal", dateKey),
    (snapshot) => {
      try {
        onEntry(
          snapshot.exists()
            ? parseJournalEntry(
                snapshot.id,
                snapshot.data({ serverTimestamps: "estimate" }),
              )
            : null,
        );
      } catch (error) {
        onError(
          error instanceof Error ? error : new Error("Journal data could not be read."),
        );
      }
    },
    onError,
  );
}

export async function saveJournalEntry(
  db: Firestore,
  uid: string,
  dateKey: string,
  fields: JournalFields,
) {
  validateJournalFields(dateKey, fields);
  const ref = doc(db, "users", uid, "journal", dateKey);
  await runTransaction(db, async (transaction) => {
    const existing = await transaction.get(ref);
    transaction.set(ref, {
      dateKey,
      ...fields,
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });
}
