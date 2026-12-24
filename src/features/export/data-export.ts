import {
  collection,
  doc,
  getDoc,
  getDocs,
  type DocumentData,
  type Firestore,
  type QuerySnapshot,
} from "firebase/firestore";
import { parseSession } from "@/features/sessions/repository";
import type { StudySession } from "@/features/sessions/types";

export interface ExportDocument {
  id: string;
  [key: string]: unknown;
}

export interface UserExportBundle {
  formatVersion: 1;
  exportedAt: string;
  userId: string;
  profile: Record<string, unknown> | null;
  categories: ExportDocument[];
  sessions: StudySession[];
  dailySummaries: ExportDocument[];
  settings: Record<string, unknown> | null;
  journal: ExportDocument[];
}

function plainValue(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(plainValue);
  if (typeof value !== "object" || value === null) return value;

  const record = value as Record<string, unknown>;
  if (typeof record.toDate === "function") {
    const date = record.toDate.call(value);
    if (date instanceof Date && Number.isFinite(date.getTime()))
      return date.toISOString();
  }
  return Object.fromEntries(
    Object.entries(record).map(([key, child]) => [key, plainValue(child)]),
  );
}

function documents(snapshots: QuerySnapshot<DocumentData>): ExportDocument[] {
  return snapshots.docs.map((snapshot) => ({
    ...(plainValue(snapshot.data({ serverTimestamps: "estimate" })) as Record<
      string,
      unknown
    >),
    id: snapshot.id,
  }));
}

export async function loadUserExportBundle(
  db: Firestore,
  uid: string,
  exportedAt = new Date(),
): Promise<UserExportBundle> {
  const userRef = doc(db, "users", uid);
  const [profile, categories, sessions, summaries, settings, journal] = await Promise.all(
    [
      getDoc(userRef),
      getDocs(collection(db, "users", uid, "categories")),
      getDocs(collection(db, "users", uid, "sessions")),
      getDocs(collection(db, "users", uid, "dailySummaries")),
      getDoc(doc(db, "users", uid, "settings", "preferences")),
      getDocs(collection(db, "users", uid, "journal")),
    ],
  );

  const parsedSessions = sessions.docs
    .map((snapshot) =>
      parseSession(snapshot.id, snapshot.data({ serverTimestamps: "estimate" })),
    )
    .sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());

  return {
    formatVersion: 1,
    exportedAt: exportedAt.toISOString(),
    userId: uid,
    profile: profile.exists()
      ? (plainValue(profile.data({ serverTimestamps: "estimate" })) as Record<
          string,
          unknown
        >)
      : null,
    categories: documents(categories),
    sessions: parsedSessions,
    dailySummaries: documents(summaries),
    settings: settings.exists()
      ? (plainValue(settings.data({ serverTimestamps: "estimate" })) as Record<
          string,
          unknown
        >)
      : null,
    journal: documents(journal),
  };
}

const CSV_COLUMNS: (keyof StudySession | "category" | "subcategory" | "categoryPath")[] =
  [
    "id",
    "dateKey",
    "startedAt",
    "endedAt",
    "focusedMs",
    "configuredMs",
    "pausedMs",
    "status",
    "mode",
    "category",
    "subcategory",
    "categoryPath",
    "notes",
  ];

function csvCell(value: unknown): string {
  const raw =
    value instanceof Date
      ? value.toISOString()
      : value === null || value === undefined
        ? ""
        : String(value);
  const safe = /^[\u0000-\u0020]*[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replaceAll('"', '""')}"`;
}

function sessionCell(session: StudySession, column: (typeof CSV_COLUMNS)[number]) {
  if (column === "category") return session.categoryNames[0] ?? "";
  if (column === "subcategory") {
    return session.categoryNames.length > 1 ? (session.categoryNames.at(-1) ?? "") : "";
  }
  if (column === "categoryPath") return session.categoryNames.join(" / ");
  return session[column];
}

export function sessionsToCsv(sessions: readonly StudySession[]): string {
  const header = CSV_COLUMNS.map(csvCell).join(",");
  const rows = [...sessions]
    .sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime())
    .map((session) =>
      CSV_COLUMNS.map((column) => csvCell(sessionCell(session, column))).join(","),
    );
  return [header, ...rows].join("\r\n");
}

export function userExportJson(bundle: UserExportBundle): string {
  return `${JSON.stringify(bundle, null, 2)}\n`;
}
