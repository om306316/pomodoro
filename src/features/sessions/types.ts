import type { DateKey } from "@/lib/dates";

export type SessionMode = "pomodoro" | "custom" | "manual";
export type SessionStatus = "completed" | "partial";
export type SessionSource = "timer" | "manual";

export interface StudySession {
  id: string;
  userId: string;
  type: "focus";
  mode: SessionMode;
  status: SessionStatus;
  categoryId: string | null;
  subcategoryId: string | null;
  categoryPath: string[];
  categoryNames: string[];
  startedAt: Date;
  endedAt: Date;
  focusedMs: number;
  configuredMs: number;
  pausedMs: number;
  dateKey: DateKey;
  notes: string;
  source: SessionSource;
  createdAt: Date;
  updatedAt: Date;
  correctedAt: Date | null;
}

export interface SessionCorrection {
  startedAt: Date;
  endedAt: Date;
  focusedMs: number;
  status: SessionStatus;
  categoryPath: string[];
  categoryNames: string[];
  notes: string;
}
