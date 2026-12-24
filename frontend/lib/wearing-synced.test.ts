import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forgetSynced, readSynced, wearingSettled, writeSynced } from "./wearing-synced";

let data: Map<string, string>;

beforeEach(() => {
  data = new Map();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
      removeItem: (key: string) => void data.delete(key),
    },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the remembered outfit signature", () => {
  it("is removed on request", () => {
    writeSynced("u1:{}");
    expect(readSynced()).toBe("u1:{}");
    forgetSynced();
    expect(readSynced()).toBeNull();
  });

  it("counts as settled when nothing is stored or the stored one is the current outfit", () => {
    expect(wearingSettled("u1:a")).toBe(true);
    writeSynced("u1:a");
    expect(wearingSettled("u1:a")).toBe(true);
    expect(wearingSettled(null)).toBe(true);
  });

  it("is not settled while the stored signature differs from the current outfit", () => {
    writeSynced("u1:old");
    expect(wearingSettled("u1:new")).toBe(false);
  });
});
