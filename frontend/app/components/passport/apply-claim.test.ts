import { beforeEach, describe, expect, it, vi } from "vitest";

const storage = new Map<string, string>();

beforeEach(() => {
  storage.clear();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => void storage.set(key, value),
      removeItem: (key: string) => void storage.delete(key),
    },
    dispatchEvent: () => true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  });
  vi.resetModules();
});

const claimed = {
  player: { name: "Mimi", uid: "", server: "", starCode: "", neighbor: "" },
  planetName: "Moon",
  character: { pieces: { top: 60372, hair: 60388 } },
} as never;

describe("claiming a passport", () => {
  it("puts the claimed outfit in the next planet save", async () => {
    storage.set("mp-character", JSON.stringify({ pieces: {} }));
    const { applyClaim } = await import("./apply-claim");
    const { planetPayload } = await import("@/app/components/account/planet-payload");
    applyClaim(claimed);
    const sent = planetPayload();
    expect(sent.character?.pieces).toEqual({ top: 60372, hair: 60388 });
    expect(sent.name).toBe("Moon");
    expect(sent.player?.name).toBe("Mimi");
  });

  it("never sends an empty character when none is stored", async () => {
    const { planetPayload } = await import("@/app/components/account/planet-payload");
    expect("character" in planetPayload()).toBe(false);
  });
});
