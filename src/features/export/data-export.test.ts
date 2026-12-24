import { describe, expect, it } from "vitest";
import { sessionsToCsv, userExportJson, type UserExportBundle } from "./data-export";
import type { StudySession } from "@/features/sessions/types";

const session: StudySession = {
  id: "session-1",
  userId: "user-1",
  type: "focus",
  mode: "manual",
  status: "completed",
  categoryId: "category-1",
  subcategoryId: null,
  categoryPath: ["category-1"],
  categoryNames: ["=1+1"],
  startedAt: new Date("2026-04-30T09:00:00.000Z"),
  endedAt: new Date("2026-04-30T09:25:00.000Z"),
  focusedMs: 25 * 60_000,
  configuredMs: 25 * 60_000,
  pausedMs: 0,
  dateKey: "2026-04-30",
  notes: 'Read, then wrote "tests"',
  source: "manual",
  createdAt: new Date("2026-04-30T09:25:00.000Z"),
  updatedAt: new Date("2026-04-30T09:25:00.000Z"),
  correctedAt: null,
};

describe("data export", () => {
  it("writes a sorted RFC-style CSV and protects spreadsheet formula cells", () => {
    const earlier = {
      ...session,
      id: "session-0",
      dateKey: "2026-04-29",
      startedAt: new Date("2026-04-29T09:00:00.000Z"),
      endedAt: new Date("2026-04-29T09:25:00.000Z"),
    };
    const csv = sessionsToCsv([session, earlier]);
    expect(csv.startsWith('"id","dateKey","startedAt"')).toBe(true);
    expect(csv.indexOf('"session-0"')).toBeLessThan(csv.indexOf('"session-1"'));
    expect(csv).toContain('"\'=1+1"');
    expect(csv).toContain('"Read, then wrote ""tests"""');
    expect(csv).toContain('"manual","\'=1+1","","\'=1+1","Read, then wrote ""tests"""');
  });

  it("serializes the complete backup as readable JSON with ISO timestamps", () => {
    const bundle: UserExportBundle = {
      formatVersion: 1,
      exportedAt: "2026-04-30T10:00:00.000Z",
      userId: "user-1",
      profile: null,
      categories: [],
      sessions: [session],
      dailySummaries: [],
      settings: null,
      journal: [],
    };
    const parsed = JSON.parse(userExportJson(bundle)) as {
      formatVersion: number;
      sessions: { startedAt: string }[];
    };
    expect(parsed.formatVersion).toBe(1);
    expect(parsed.sessions[0]?.startedAt).toBe("2026-04-30T09:00:00.000Z");
  });
});
