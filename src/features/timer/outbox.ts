import { SessionDataError } from "@/features/sessions/repository";
import type { FinishedFocus } from "./engine";

/**
 * Errors that will fail the same way on every retry: the record breaks a data
 * rule (e.g. a focus phase paused for more than a day spans over the 24-hour
 * limit). Network and availability errors are transient.
 */
export function isPermanentWriteError(error: unknown): boolean {
  if (error instanceof SessionDataError) return true;
  const code = (error as { code?: unknown } | null)?.code;
  return code === "permission-denied" || code === "invalid-argument";
}

export interface OutboxFlushResult {
  /** Records that can never be written as they are; they stay queued, unchanged. */
  rejected: { record: FinishedFocus; error: unknown }[];
  /** The last transient failure, when a later retry may succeed. */
  transientError: unknown;
}

/**
 * Writes every due record in order. A failing record never blocks the ones
 * after it; successful writes are removed from the outbox, failed ones stay.
 */
export async function flushOutbox(
  records: readonly FinishedFocus[],
  write: (record: FinishedFocus) => Promise<unknown>,
  remove: (record: FinishedFocus) => Promise<unknown>,
  stopped: () => boolean = () => false,
): Promise<OutboxFlushResult> {
  const result: OutboxFlushResult = { rejected: [], transientError: null };
  for (const record of records) {
    if (stopped()) break;
    try {
      await write(record);
    } catch (error) {
      if (isPermanentWriteError(error)) result.rejected.push({ record, error });
      else result.transientError = error;
      continue;
    }
    await remove(record);
  }
  return result;
}
