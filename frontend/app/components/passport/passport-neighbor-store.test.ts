import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NEIGHBOR_PORTRAIT_KEY } from "@/lib/passport-neighbor";
import { forgetPortrait, keepPortrait, readStoredPortrait, switchPortrait } from "./passport-neighbor-store";

const LOOK = { pieces: { hat: 60318 }, skin: "1" };
const PORTRAIT = { who: "mobai", look: LOOK, pose: null, view: null, at: null };

let data: Map<string, string>;
let broken: boolean;
let changes: number;

beforeEach(() => {
  data = new Map([
    ["mp-character", '{"pieces":{"top":1}}'],
    ["mp-studio-looks", "[]"],
  ]);
  broken = false;
  changes = 0;
  const events = new EventTarget();
  events.addEventListener("mp-passport-neighbor-change", () => {
    changes += 1;
  });
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => {
        if (broken) throw new Error("full");
        data.set(key, value);
      },
      removeItem: (key: string) => {
        data.delete(key);
      },
    },
    dispatchEvent: (event: Event) => events.dispatchEvent(event),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the portrait kept for a visitor's passport", () => {
  it("keeps the neighbor, what they wear and that it is switched on", () => {
    expect(readStoredPortrait()).toBeNull();
    expect(keepPortrait(PORTRAIT)).toBe(true);
    expect(readStoredPortrait()).toEqual({ ...PORTRAIT, on: true });
    expect(changes).toBe(1);
  });

  it("never touches the player's own character or saved looks", () => {
    keepPortrait(PORTRAIT);
    switchPortrait(false);
    forgetPortrait();
    expect(data.get("mp-character")).toBe('{"pieces":{"top":1}}');
    expect(data.get("mp-studio-looks")).toBe("[]");
    expect([...data.keys()].sort()).toEqual(["mp-character", "mp-studio-looks"]);
  });

  it("switches off without forgetting, and forgets for good on removal", () => {
    keepPortrait(PORTRAIT);
    expect(switchPortrait(false)).toBe(true);
    expect(readStoredPortrait()).toEqual({ ...PORTRAIT, on: false });
    expect(switchPortrait(true)).toBe(true);
    expect(readStoredPortrait()?.on).toBe(true);
    expect(forgetPortrait()).toBe(true);
    expect(readStoredPortrait()).toBeNull();
    expect(data.has(NEIGHBOR_PORTRAIT_KEY)).toBe(false);
  });

  it("has nothing to switch when nothing is kept", () => {
    expect(switchPortrait(true)).toBe(false);
    expect(changes).toBe(0);
  });

  it("answers with the same object until something changes", () => {
    keepPortrait(PORTRAIT);
    expect(readStoredPortrait()).toBe(readStoredPortrait());
  });

  it("reports a browser that will not store it, and keeps the old choice", () => {
    keepPortrait(PORTRAIT);
    broken = true;
    expect(keepPortrait({ ...PORTRAIT, who: "isaki" })).toBe(false);
    expect(readStoredPortrait()?.who).toBe("mobai");
  });

  it("reads damaged storage as nothing", () => {
    data.set(NEIGHBOR_PORTRAIT_KEY, "{not json");
    expect(readStoredPortrait()).toBeNull();
    data.set(NEIGHBOR_PORTRAIT_KEY, JSON.stringify({ v: 1, who: "mobai", look: "bare" }));
    expect(readStoredPortrait()).toBeNull();
  });
});
