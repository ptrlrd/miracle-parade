import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addSavedLook, savedLooksKeyFor } from "@/lib/saved-looks";
import { readSavedLooks, writeSavedLooks } from "./saved-looks-store";

let data: Map<string, string>;

beforeEach(() => {
  data = new Map();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
      removeItem: (key: string) => void data.delete(key),
    },
    dispatchEvent: () => true,
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const entry = (id: string, name: string) => ({ id, name, look: { pieces: { top: 101 } }, savedAt: 1 });

describe("saved looks by key", () => {
  it("keeps each character's looks in their own key and the player's untouched", () => {
    const player = savedLooksKeyFor(null);
    const manna = savedLooksKeyFor("manna");
    const mors = savedLooksKeyFor("mors");
    expect(writeSavedLooks(addSavedLook([], entry("a", "Player look")), player)).toBe(true);
    expect(writeSavedLooks(addSavedLook([], entry("b", "Manna look")), manna)).toBe(true);
    expect([...data.keys()].sort()).toEqual(["mp-studio-looks", "mp-studio-looks-n-manna"]);
    expect(readSavedLooks(player).map((look) => look.name)).toEqual(["Player look"]);
    expect(readSavedLooks(manna).map((look) => look.name)).toEqual(["Manna look"]);
    expect(readSavedLooks(mors)).toEqual([]);
  });

  it("clears only the key it was given", () => {
    const player = savedLooksKeyFor(null);
    const tika = savedLooksKeyFor("tika");
    writeSavedLooks(addSavedLook([], entry("a", "Player look")), player);
    writeSavedLooks(addSavedLook([], entry("b", "Tika look")), tika);
    writeSavedLooks([], tika);
    expect(data.has(tika)).toBe(false);
    expect(readSavedLooks(player)).toHaveLength(1);
  });
});
