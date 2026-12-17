import { describe, expect, it, vi } from "vitest";
import { loadOnce } from "./load-once";

describe("loadOnce", () => {
  it("imports once and shares the result", async () => {
    const importer = vi.fn(() => Promise.resolve({ default: 1 }));
    const load = loadOnce(importer);
    const [first, second] = await Promise.all([load(), load()]);
    expect(first).toBe(second);
    expect(await load()).toEqual({ default: 1 });
    expect(importer).toHaveBeenCalledTimes(1);
  });

  it("answers null instead of rejecting, and tries again later", async () => {
    const importer = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error("Loading chunk failed"))
      .mockResolvedValueOnce("loaded");
    const load = loadOnce(importer);
    expect(await load()).toBeNull();
    expect(await load()).toBe("loaded");
    expect(importer).toHaveBeenCalledTimes(2);
  });

  it("answers null when the importer throws before returning a promise", async () => {
    const load = loadOnce<string>(() => {
      throw new Error("sync");
    });
    expect(await load()).toBeNull();
  });
});
