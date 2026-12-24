import { pathTo } from "@/features/categories/tree";
import type { Category } from "@/features/categories/types";
import type { SessionStatus, StudySession } from "./types";

export interface SessionEditorValue {
  startedAt: Date;
  endedAt: Date;
  focusedMs: number;
  status: SessionStatus;
  categoryPath: string[];
  categoryNames: string[];
  notes: string;
}

/** The editor's form fields, as the user sees and edits them. */
export interface SessionEditorFields {
  started: string;
  ended: string;
  minutes: string;
  categoryId: string;
  status: SessionStatus;
  notes: string;
}

export function localDateTimeValue(value: Date) {
  const local = new Date(value.getTime() - value.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function fromLocalDateTime(value: string) {
  const result = new Date(value);
  return Number.isFinite(result.getTime()) ? result : null;
}

export function initialEditorFields(
  existing: StudySession | null,
  now: Date,
): SessionEditorFields {
  const endedAt = existing?.endedAt ?? now;
  const startedAt = existing?.startedAt ?? new Date(endedAt.getTime() - 25 * 60_000);
  return {
    started: localDateTimeValue(startedAt),
    ended: localDateTimeValue(endedAt),
    minutes: String(
      Math.max(1, Math.round((existing?.focusedMs ?? 25 * 60_000) / 60_000)),
    ),
    categoryId: existing?.categoryPath.at(-1) ?? "",
    status: existing?.status ?? "completed",
    notes: existing?.notes ?? "",
  };
}

/**
 * Turns the form into a session value. The inputs only show whole minutes and
 * the current category tree, so for an existing session every field the user
 * left untouched keeps its exact recorded value: seconds in the timestamps,
 * the precise focused duration and the historical category path and names.
 */
export function resolveEditorValue(
  existing: StudySession | null,
  initial: SessionEditorFields,
  fields: SessionEditorFields,
  byId: ReadonlyMap<string, Category>,
): { value: SessionEditorValue } | { error: string } {
  const startedAt =
    existing && fields.started === initial.started
      ? existing.startedAt
      : fromLocalDateTime(fields.started);
  const endedAt =
    existing && fields.ended === initial.ended
      ? existing.endedAt
      : fromLocalDateTime(fields.ended);
  const minutes = Number(fields.minutes);
  if (!startedAt || !endedAt || !Number.isFinite(minutes) || minutes <= 0) {
    return { error: "Enter valid session times and a positive focus duration." };
  }
  const keepPath = existing !== null && fields.categoryId === initial.categoryId;
  const path = keepPath || !fields.categoryId ? [] : pathTo(byId, fields.categoryId);
  if (!keepPath && fields.categoryId && path.length === 0) {
    return { error: "The selected category is no longer available." };
  }
  return {
    value: {
      startedAt,
      endedAt,
      focusedMs:
        existing && fields.minutes === initial.minutes
          ? existing.focusedMs
          : Math.round(minutes * 60_000),
      status: existing ? fields.status : "completed",
      categoryPath: keepPath
        ? [...existing.categoryPath]
        : path.map((category) => category.id),
      categoryNames: keepPath
        ? [...existing.categoryNames]
        : path.map((category) => category.name),
      notes: fields.notes,
    },
  };
}
