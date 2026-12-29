import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_PREFS, STUDIO_PREFS_KEY, parsePrefs, readPrefs, updatePrefs } from "./studio-prefs-store";

const old = (value: object) => JSON.stringify({ v: 1, quality: "hd", setFeatures: "set", autoRotate: true, ...value });

describe("settings from before the background picker", () => {
  it("treat the old default as never chosen and keep everything else", () => {
    expect(parsePrefs(old({ backdrop: "glow" }))).toEqual({
      quality: "hd",
      setFeatures: "set",
      autoRotate: true,
      background: null,
    });
  });

  it("keep a color the player really picked", () => {
    expect(parsePrefs(old({ backdrop: "night" })).background).toBe("night");
  });
});

describe("settings from now on", () => {
  it("keep Teal glow when it was picked", () => {
    expect(parsePrefs(JSON.stringify({ v: 2, background: "glow" })).background).toBe("glow");
  });

  it("drop a background that is no longer offered", () => {
    expect(parsePrefs(JSON.stringify({ v: 2, quality: "lite", background: "gone" }))).toMatchObject({
      quality: "lite",
      background: null,
    });
  });

  it.each([null, "", "{", "[]", "null", JSON.stringify({ v: 3, background: "night" })])("start fresh from %s", (raw) => {
    expect(parsePrefs(raw)).toEqual(DEFAULT_PREFS);
  });
});

describe("saving a choice", () => {
  const kept = new Map<string, string>();
  beforeEach(() => {
    kept.clear();
    vi.stubGlobal("window", {
      localStorage: { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value) },
      dispatchEvent: () => true,
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("does not record a background when only another setting changes", () => {
    kept.set(STUDIO_PREFS_KEY, old({ backdrop: "glow" }));
    updatePrefs({ quality: "lite" });
    expect(JSON.parse(kept.get(STUDIO_PREFS_KEY)!)).toMatchObject({ v: 2, quality: "lite", background: null });
    updatePrefs({ background: "pink-tree" });
    expect(readPrefs().background).toBe("pink-tree");
  });
});
