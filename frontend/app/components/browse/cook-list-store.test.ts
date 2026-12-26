import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_PICKS } from "@/lib/cook-list";
import { COOK_STORAGE_KEY, parseCookPicks } from "./cook-list-store";

type Backing = Pick<Storage, "getItem" | "setItem">;

function stubWindow(storage: Backing) {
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
  const data = new Map<string, string>(initial === undefined ? [] : [[COOK_STORAGE_KEY, initial]]);
  return {
    data,
    storage: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
    },
  };
}

const BUILT_IN = ["__proto__", "toString", "hasOwnProperty", "constructor", "valueOf"];
const NOT_RECIPES = ["", "recipe.200", "Pudding", "-200", "a b"];

const load = async () => {
  vi.resetModules();
  return import("./cook-list-store");
};

describe("cook list store", () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllGlobals());

  it("starts empty, adds, removes and saves every change", async () => {
    const saved = memory();
    const events = stubWindow(saved.storage);
    const store = await load();
    expect(store.readCookList().picks).toEqual({});
    store.addPick("200", "Pudding");
    store.addPick("200", "Pudding again");
    store.addPick("201", "Fish Pie");
    expect(Object.keys(store.readCookList().picks)).toEqual(["200", "201"]);
    expect(store.readCookList().picks["200"]).toEqual({ servings: 1, name: "Pudding" });
    expect(events).toHaveLength(2);
    store.removePick("200");
    store.removePick("999");
    expect(JSON.parse(saved.data.get(COOK_STORAGE_KEY)!)).toEqual({ "201": { servings: 1, name: "Fish Pie" } });
  });

  it("reads the saved list after a reload", async () => {
    const saved = memory();
    stubWindow(saved.storage);
    const first = await load();
    first.addPick("200", "Pudding");
    first.setServings("200", 4);
    stubWindow(saved.storage);
    const again = await load();
    expect(again.readCookList().picks).toEqual({ "200": { servings: 4, name: "Pudding" } });
  });

  it("keeps servings between 1 and 99", async () => {
    stubWindow(memory().storage);
    const store = await load();
    store.addPick("200", "Pudding");
    store.setServings("200", 0);
    expect(store.readCookList().picks["200"].servings).toBe(1);
    store.setServings("200", 250);
    expect(store.readCookList().picks["200"].servings).toBe(99);
    store.setServings("200", 7.8);
    expect(store.readCookList().picks["200"].servings).toBe(7);
    store.setServings("200", Number.NaN);
    expect(store.readCookList().picks["200"].servings).toBe(1);
    store.setServings("404", 3);
    expect(store.readCookList().picks["404"]).toBeUndefined();
  });

  it("adds with the chosen number and says when the list is full", async () => {
    const full = Object.fromEntries(Array.from({ length: MAX_PICKS - 1 }, (_, at) => [String(at + 1000), { servings: 1, name: "Dish" }]));
    stubWindow(memory(JSON.stringify(full)).storage);
    const store = await load();
    expect(store.addPick("200", "Chair", 3)).toBe("added");
    expect(store.servingsOf("200")).toBe(3);
    expect(store.addPick("200", "Chair", 5)).toBe("unchanged");
    expect(store.servingsOf("200")).toBe(3);
    expect(store.addPick("201", "Table")).toBe("full");
    expect(store.isPicked("201")).toBe(false);
  });

  it("adds many at once and reports how many were already in", async () => {
    stubWindow(memory().storage);
    const store = await load();
    store.addPick("200", "Pudding");
    const result = store.addMany([
      { key: "200", name: "Pudding" },
      { key: "201", name: "Fish Pie" },
      { key: "202", name: "Tart" },
    ]);
    expect(result).toEqual({ added: 2, already: 1 });
    expect(store.readCookList().undo).toMatchObject({ kind: "add", count: 2 });
    store.undoLast();
    expect(Object.keys(store.readCookList().picks)).toEqual(["200"]);
    expect(store.addMany([{ key: "200", name: "Pudding" }])).toEqual({ added: 0, already: 1 });
    expect(store.readCookList().undo).toBeNull();
  });

  it("clears and undoes with servings kept, and undoes one removal", async () => {
    stubWindow(memory().storage);
    const store = await load();
    store.addPick("200", "Pudding");
    store.addPick("201", "Fish Pie");
    store.setServings("200", 3);
    store.clearAll();
    expect(store.readCookList().picks).toEqual({});
    expect(store.readCookList().undo).toMatchObject({ kind: "clear", count: 2 });
    store.undoLast();
    expect(store.readCookList().picks["200"].servings).toBe(3);
    expect(store.readCookList().undo).toBeNull();
    store.removePick("201");
    expect(store.readCookList().undo).toMatchObject({ kind: "remove", name: "Fish Pie" });
    store.undoLast();
    expect(Object.keys(store.readCookList().picks).sort()).toEqual(["200", "201"]);
  });

  it("drops the undo as soon as anything else changes", async () => {
    stubWindow(memory().storage);
    const store = await load();
    store.addPick("200", "Pudding");
    store.clearAll();
    store.addPick("201", "Fish Pie");
    expect(store.readCookList().undo).toBeNull();
    store.undoLast();
    expect(Object.keys(store.readCookList().picks)).toEqual(["201"]);
  });

  it("follows another tab", async () => {
    const saved = memory();
    stubWindow(saved.storage);
    const store = await load();
    store.addPick("200", "Pudding");
    saved.data.set(COOK_STORAGE_KEY, JSON.stringify({ "300": { servings: 2, name: "Other" } }));
    store.syncCookList();
    expect(store.readCookList().picks).toEqual({ "300": { servings: 2, name: "Other" } });
  });

  it("works in memory and flags it when the browser will not save", async () => {
    stubWindow({
      getItem: () => null,
      setItem: () => {
        throw new Error("full");
      },
    });
    const store = await load();
    expect(store.readCookList().saving).toBe(true);
    store.addPick("200", "Pudding");
    expect(store.readCookList().saving).toBe(false);
    expect(Object.keys(store.readCookList().picks)).toEqual(["200"]);
    store.setServings("200", 2);
    expect(store.readCookList().picks["200"].servings).toBe(2);
  });

  it("works when reading storage throws", async () => {
    stubWindow({
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    });
    const store = await load();
    expect(store.readCookList().saving).toBe(false);
    store.addPick("200", "Pudding");
    expect(Object.keys(store.readCookList().picks)).toEqual(["200"]);
    expect(store.readCookList().saving).toBe(false);
  });

  it("keeps the same snapshot object until something changes", async () => {
    stubWindow(memory().storage);
    const store = await load();
    store.addPick("200", "Pudding");
    expect(store.readCookList()).toBe(store.readCookList());
  });
});

describe("reading saved text", () => {
  it("ignores corrupted text and bad entries and clamps what it keeps", () => {
    expect(parseCookPicks(null)).toEqual({});
    expect(parseCookPicks("{nope")).toEqual({});
    expect(parseCookPicks("[1,2]")).toEqual({});
    expect(parseCookPicks('"text"')).toEqual({});
    expect(
      parseCookPicks(
        JSON.stringify({
          "200": { servings: 500, name: "Pudding" },
          "bad key!": { servings: 1, name: "x" },
          "201": "nope",
          "202": { servings: "3", name: 42 },
          "203": null,
        }),
      ),
    ).toEqual({ "200": { servings: 99, name: "Pudding" }, "202": { servings: 3, name: "" } });
  });

  it("limits the length of names", () => {
    const picks = parseCookPicks(JSON.stringify({ "200": { servings: 1, name: "x".repeat(500) } }));
    expect(picks["200"].name).toHaveLength(80);
  });

  it("removes control, bidi and zero-width characters and line breaks from names", () => {
    const hidden = "\u0000\u0009\u000a\u000d\u001f\u007f\u0085\u009f\u061c\u200b\u200e\u200f\u2028\u2029\u202e\u2060\u2066\u2069\ufeff";
    for (const char of hidden) {
      const picks = parseCookPicks(JSON.stringify({ "200": { servings: 1, name: `Pud${char}ding` } }));
      expect(picks["200"].name, char.codePointAt(0)!.toString(16)).toBe("Pudding");
    }
    const padded = parseCookPicks(JSON.stringify({ "200": { servings: 1, name: "\u200b".repeat(200) + "Pudding" } }));
    expect(padded["200"].name).toBe("Pudding");
  });

  it("keeps accents, other scripts and punctuation in names", () => {
    for (const name of ["Crème brûlée", "Phở bò (đặc biệt)", "料理「夏」", "Борщ & хлеб", "Kid's 7-Up"]) {
      expect(parseCookPicks(JSON.stringify({ "200": { servings: 1, name } }))["200"].name).toBe(name);
    }
  });

  it("keeps recipe keys only", () => {
    const entry = '{"servings":2,"name":"x"}';
    const raw = `{${[...BUILT_IN, ...NOT_RECIPES, "112519", "cottage-chair-recipe"].map((key) => `"${key}":${entry}`).join(",")}}`;
    const picks = parseCookPicks(raw);
    expect(Object.keys(picks)).toEqual(["112519", "cottage-chair-recipe"]);
    expect(Object.getPrototypeOf(picks)).toBe(Object.prototype);
  });
});

describe("adding from the page", () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllGlobals());

  it("cleans the name so a copied list cannot gain a line", async () => {
    const saved = memory();
    stubWindow(saved.storage);
    const store = await load();
    store.addPick("200", "Pudding\nFake x9\u202e");
    store.addMany([{ key: "201", name: "Fish\u2028 Pie\u200b" }]);
    expect(Object.values(store.readCookList().picks).map((pick) => pick.name)).toEqual(["PuddingFake x9", "Fish Pie"]);
    expect(JSON.parse(saved.data.get(COOK_STORAGE_KEY)!)["200"].name).toBe("PuddingFake x9");
  });

  it("never treats a built-in object key as a pick", async () => {
    const saved = memory();
    const events = stubWindow(saved.storage);
    const store = await load();
    for (const key of [...BUILT_IN, ...NOT_RECIPES]) {
      expect(store.isPicked(key), key).toBe(false);
      expect(store.servingsOf(key), key).toBe(0);
      store.addPick(key, "x");
      store.removePick(key);
      store.setServings(key, 5);
    }
    expect(store.addMany([...BUILT_IN, ...NOT_RECIPES].map((key) => ({ key, name: "x" })))).toEqual({ added: 0, already: 0 });
    expect(store.readCookList()).toMatchObject({ picks: {}, undo: null });
    expect(events).toEqual([]);
    expect(saved.data.size).toBe(0);
    expect((Object.prototype as unknown as Record<string, unknown>).servings).toBeUndefined();
  });
});
