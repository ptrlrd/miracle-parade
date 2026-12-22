import { describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ cacheLife: () => undefined, cacheTag: () => undefined }));
vi.mock("next/server", () => ({ connection: async () => undefined }));

import { retryOnce } from "@/lib/backend";

describe("retryOnce", () => {
  it("returns the first answer without a second call", async () => {
    const attempt = vi.fn().mockResolvedValue("ok");
    expect(await retryOnce(attempt, 0)).toBe("ok");
    expect(attempt).toHaveBeenCalledTimes(1);
  });

  it("tries once more after a failure and returns that answer", async () => {
    const attempt = vi.fn().mockRejectedValueOnce(new Error("500")).mockResolvedValueOnce("ok");
    expect(await retryOnce(attempt, 0)).toBe("ok");
    expect(attempt).toHaveBeenCalledTimes(2);
  });

  it("gives up after the second failure with that error", async () => {
    const attempt = vi.fn().mockRejectedValueOnce(new Error("first")).mockRejectedValueOnce(new Error("second"));
    await expect(retryOnce(attempt, 0)).rejects.toThrow("second");
    expect(attempt).toHaveBeenCalledTimes(2);
  });
});
