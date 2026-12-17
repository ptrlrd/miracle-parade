import { describe, expect, it } from "vitest";
import { SYNC_RETRY_DELAYS, syncRetryDelay } from "./sync-retry";

describe("syncRetryDelay", () => {
  it("backs off after each failure and then stops", () => {
    expect(syncRetryDelay(1)).toBe(SYNC_RETRY_DELAYS[0]);
    expect(syncRetryDelay(2)).toBeGreaterThan(syncRetryDelay(1) ?? 0);
    expect(syncRetryDelay(SYNC_RETRY_DELAYS.length)).toBe(SYNC_RETRY_DELAYS.at(-1));
    expect(syncRetryDelay(SYNC_RETRY_DELAYS.length + 1)).toBeNull();
  });

  it("has no delay before the first failure", () => {
    expect(syncRetryDelay(0)).toBeNull();
  });
});
