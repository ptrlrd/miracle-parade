import { describe, expect, it, vi } from "vitest";
import { STUDIO_HINT_KEY, StudioHint } from "./studio-hint";

describe("the first-visit hint", () => {
  it("goes away after the first change and never returns on this device", () => {
    const data = new Map<string, string>();
    const storage = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) };
    const hint = new StudioHint(() => storage);
    const told = vi.fn();
    hint.subscribe(told);
    expect(hint.wanted()).toBe(true);
    hint.dismiss();
    hint.dismiss();
    expect(hint.wanted()).toBe(false);
    expect(told).toHaveBeenCalledTimes(1);
    expect(data.has(STUDIO_HINT_KEY)).toBe(true);
    expect(new StudioHint(() => storage).wanted()).toBe(false);
  });

  it("still goes away when the browser blocks storage", () => {
    const hint = new StudioHint(() => {
      throw new Error("blocked");
    });
    expect(hint.wanted()).toBe(true);
    hint.dismiss();
    expect(hint.wanted()).toBe(false);
  });
});
