import { describe, expect, it, vi } from "vitest";
import { SessionDataError } from "@/features/sessions/repository";
import type { FinishedFocus } from "./engine";
import { flushOutbox } from "./outbox";

const record = (sessionId: string) => ({ sessionId }) as FinishedFocus;

describe("flushOutbox", () => {
  it("keeps a rejected record queued and still writes the records after it", async () => {
    const tooLong = new SessionDataError(
      "A focus session cannot span more than 24 hours.",
    );
    const write = vi.fn(async (r: FinishedFocus) => {
      if (r.sessionId === "paused-for-two-days") throw tooLong;
    });
    const remove = vi.fn<(record: FinishedFocus) => Promise<void>>(async () => {});
    const result = await flushOutbox(
      [record("paused-for-two-days"), record("next"), record("later")],
      write,
      remove,
    );
    expect(write).toHaveBeenCalledTimes(3);
    expect(remove.mock.calls.map(([r]) => r!.sessionId)).toEqual(["next", "later"]);
    expect(result).toEqual({
      rejected: [{ record: record("paused-for-two-days"), error: tooLong }],
      transientError: null,
    });
  });

  it("reports transient failures for retry without dropping or blocking records", async () => {
    const offline = Object.assign(new Error("Network unavailable"), {
      code: "unavailable",
    });
    const write = vi
      .fn<(r: FinishedFocus) => Promise<void>>()
      .mockRejectedValueOnce(offline)
      .mockResolvedValue(undefined);
    const remove = vi.fn<(record: FinishedFocus) => Promise<void>>(async () => {});
    const result = await flushOutbox([record("a"), record("b")], write, remove);
    expect(remove.mock.calls.map(([r]) => r!.sessionId)).toEqual(["b"]);
    expect(result).toEqual({ rejected: [], transientError: offline });
  });

  it("treats rules rejections as permanent and stops when the flush is cancelled", async () => {
    const denied = Object.assign(new Error("Missing or insufficient permissions."), {
      code: "permission-denied",
    });
    let stop = false;
    const write = vi.fn(async () => {
      stop = true;
      throw denied;
    });
    const result = await flushOutbox(
      [record("a"), record("b")],
      write,
      async () => {},
      () => stop,
    );
    expect(write).toHaveBeenCalledTimes(1);
    expect(result.rejected).toEqual([{ record: record("a"), error: denied }]);
  });
});
