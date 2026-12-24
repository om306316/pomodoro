import { Timestamp } from "firebase/firestore";
import { describe, expect, it } from "vitest";
import {
  isValidJournalDateKey,
  parseJournalEntry,
  validateJournalFields,
  type JournalFields,
} from "./journal-repository";

const fields: JournalFields = {
  learned: "A useful pattern",
  accomplished: "Finished the exercise",
  tomorrow: "Review the notes",
};

describe("journal data", () => {
  it("accepts real calendar dates and rejects normalized invalid dates", () => {
    expect(isValidJournalDateKey("2026-04-30")).toBe(true);
    expect(isValidJournalDateKey("2026-02-30")).toBe(false);
    expect(isValidJournalDateKey("2026-4-03")).toBe(false);
  });

  it("enforces the Firestore field length limit", () => {
    expect(() => validateJournalFields("2026-04-30", fields)).not.toThrow();
    expect(() =>
      validateJournalFields("2026-04-30", { ...fields, learned: "x".repeat(4001) }),
    ).toThrow("4000 characters or fewer");
  });

  it("parses a stored entry and rejects a mismatched document date", () => {
    const stamp = Timestamp.fromDate(new Date("2026-04-30T12:00:00.000Z"));
    expect(
      parseJournalEntry("2026-04-30", {
        dateKey: "2026-04-30",
        ...fields,
        createdAt: stamp,
        updatedAt: stamp,
      }),
    ).toMatchObject({ dateKey: "2026-04-30", ...fields });
    expect(() =>
      parseJournalEntry("2026-04-30", {
        dateKey: "2026-04-29",
        ...fields,
        createdAt: stamp,
        updatedAt: stamp,
      }),
    ).toThrow("invalid fields");
  });
});
