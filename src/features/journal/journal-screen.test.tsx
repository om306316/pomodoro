import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { addDays } from "date-fns";
import { describe, expect, it, vi } from "vitest";
import { toDateKey } from "@/lib/dates";
import type { JournalEntry } from "./journal-repository";

const entry = (dateKey: string, learned: string): JournalEntry => ({
  dateKey,
  learned,
  accomplished: `Finished ${dateKey}`,
  tomorrow: "Review",
  createdAt: new Date(),
  updatedAt: new Date(),
});

const today = new Date();
const recent = Array.from({ length: 180 }, (_, day) =>
  entry(toDateKey(addDays(today, -day)), `Day ${day}`),
);
const oldDate = toDateKey(addDays(today, -400));
const saveJournalEntry = vi.fn(async () => {});

vi.mock("@/features/auth/auth-provider", () => ({ useUser: () => ({ uid: "u1" }) }));
vi.mock("@/lib/firebase/client", () => ({ requireFirebase: () => ({ db: {} }) }));
vi.mock("./journal-repository", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./journal-repository")>()),
  subscribeJournalEntries: (
    _db: unknown,
    _uid: string,
    onEntries: (entries: JournalEntry[]) => void,
  ) => {
    onEntries(recent);
    return () => {};
  },
  subscribeJournalEntry: (
    _db: unknown,
    _uid: string,
    dateKey: string,
    onEntry: (entry: JournalEntry | null) => void,
  ) => {
    queueMicrotask(() =>
      onEntry(dateKey === oldDate ? entry(oldDate, "Segment trees") : null),
    );
    return () => {};
  },
  saveJournalEntry: (...args: unknown[]) => saveJournalEntry(...(args as [])),
}));

const { JournalScreen } = await import("./journal-screen");

describe("JournalScreen", () => {
  it("loads and keeps a saved entry older than the recent window when editing it", async () => {
    render(<JournalScreen />);
    fireEvent.change(screen.getByLabelText("Journal date"), {
      target: { value: oldDate },
    });
    const learned = screen.getByLabelText("What did you learn?");
    await waitFor(() => expect(learned).toHaveValue("Segment trees"));
    expect(screen.getByText("Saved reflection")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("What will you focus on next?"), {
      target: { value: "Fenwick trees" },
    });
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => expect(saveJournalEntry).toHaveBeenCalledTimes(1));
    expect(saveJournalEntry).toHaveBeenCalledWith({}, "u1", oldDate, {
      learned: "Segment trees",
      accomplished: `Finished ${oldDate}`,
      tomorrow: "Fenwick trees",
    });
  });
});
