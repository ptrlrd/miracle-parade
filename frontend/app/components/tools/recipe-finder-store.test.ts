import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FINDER_STORAGE_KEY } from "./recipe-finder-store";

function stubWindow(storage: Pick<Storage, "getItem" | "setItem">) {
  const events: string[] = [];
  vi.stubGlobal("window", {
    localStorage: storage,
    dispatchEvent: (event: Event) => events.push(event.type),
    addEventListener: () => {},
    removeEventListener: () => {},
  });
  return events;
}

function memory(initial?: string) {
  const data = new Map<string, string>(initial === undefined ? [] : [[FINDER_STORAGE_KEY, initial]]);
  return {
    data,
    storage: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
    },
  };
}

const load = async () => {
  vi.resetModules();
  return import("./recipe-finder-store");
};

describe("recipe finder store", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("starts empty when nothing is saved", async () => {
    stubWindow(memory().storage);
    const store = await load();
    expect(store.readFinder().held).toEqual({});
    expect(store.readFinder().counting).toBe(false);
  });

  it("saves picks, tells listeners, and reads them back after a reload", async () => {
    const saved = memory();
    const events = stubWindow(saved.storage);
    const first = await load();
    first.changeFinder((current) => ({ held: { ...current.held, "crop.1": 3 }, counting: true }));
    expect(events).toEqual(["mp-recipe-finder-change"]);
    expect(JSON.parse(saved.data.get(FINDER_STORAGE_KEY)!)).toMatchObject({ held: { "crop.1": 3 }, counting: true });

    stubWindow(saved.storage);
    const reloaded = await load();
    expect(reloaded.readFinder()).toMatchObject({ held: { "crop.1": 3 }, counting: true });
  });

  it("falls back to an empty state when the saved text is corrupted", async () => {
    stubWindow(memory("{not json").storage);
    const store = await load();
    expect(store.readFinder().held).toEqual({});
    expect(store.readFinder().mode).toBe("cooking");
  });

  it("drops bad values from tampered storage", async () => {
    stubWindow(memory(JSON.stringify({ held: { "crop.1": -4, "crop.2": "x", "crop.3": 5 }, mode: "nope" })).storage);
    const store = await load();
    expect(store.readFinder().held).toEqual({ "crop.3": 5 });
    expect(store.readFinder().mode).toBe("cooking");
  });

  it("keeps working in memory when storage refuses to read or write", async () => {
    const events = stubWindow({
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("full");
      },
    });
    const store = await load();
    expect(store.readFinder().held).toEqual({});
    store.changeFinder(() => ({ held: { "crop.9": 2 } }));
    expect(store.readFinder().held).toEqual({ "crop.9": 2 });
    expect(events).toEqual(["mp-recipe-finder-change"]);
  });
});
