import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import eng from "@/messages/eng.json";
import { catalogOf, planFromSearch, writePlanParams, type PlannerPiece, type Room } from "./house-plan";
import {
  BACKDROP_PARAM,
  BACKDROP_STORAGE_KEY,
  backdropClass,
  backdropFromSearch,
  chosenBackdrop,
  DEFAULT_BACKDROP,
  PLANNER_BACKDROPS,
  readBackdrop,
  shownBackdrop,
  writeBackdrop,
  writeBackdropParam,
} from "./planner-backdrop";

function storageStub(initial: Record<string, string> = {}, blocked = false) {
  const store = { ...initial };
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => {
        if (blocked) throw new Error("blocked");
        return store[key] ?? null;
      },
      setItem: (key: string, value: string) => {
        if (blocked) throw new Error("blocked");
        store[key] = value;
      },
    },
  });
  return store;
}

afterEach(() => vi.unstubAllGlobals());

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");

describe("planner backdrop defaults", () => {
  it("is Soft when nothing is chosen", () => {
    expect(DEFAULT_BACKDROP).toBe("soft");
    expect(shownBackdrop(chosenBackdrop(null, null, null))).toBe("soft");
  });

  it("follows the theme: Soft resolves to a different tone in dark mode and is not white", () => {
    const light = css.match(/--backdrop-soft:\s*([^;]+);/)?.[1];
    const dark = css.match(/:root\[data-theme="dark"\] \{[\s\S]*?--backdrop-soft:\s*([^;]+);/)?.[1];
    expect(light).toBeDefined();
    expect(dark).toBe("var(--ground-deep)");
    expect(light).not.toBe(dark);
    expect(light?.toLowerCase()).not.toBe("#ffffff");
  });

  it("defines a style for every option and every option has a label in English", () => {
    for (const id of PLANNER_BACKDROPS) {
      expect(css).toContain(`.${backdropClass(id)} {`);
      expect(css).toContain(`--backdrop-${id}:`);
      expect(eng.planner.backdrop[id]).toBeTruthy();
    }
  });

  it("lets a pick this session beat the link, and the link beat the saved choice", () => {
    expect(chosenBackdrop("sky", "meadow", "night")).toBe("sky");
    expect(chosenBackdrop(null, "meadow", "night")).toBe("meadow");
    expect(chosenBackdrop(null, null, "night")).toBe("night");
  });
});

describe("planner backdrop persistence", () => {
  it("remembers the choice across reads", () => {
    const store = storageStub();
    expect(readBackdrop()).toBeNull();
    writeBackdrop("meadow");
    expect(store[BACKDROP_STORAGE_KEY]).toBe("meadow");
    expect(readBackdrop()).toBe("meadow");
  });

  it("ignores unknown saved values and survives blocked storage", () => {
    storageStub({ [BACKDROP_STORAGE_KEY]: "volcano" });
    expect(readBackdrop()).toBeNull();
    storageStub({}, true);
    expect(readBackdrop()).toBeNull();
    expect(() => writeBackdrop("night")).not.toThrow();
  });
});

const PIECES: PlannerPiece[] = [{ id: "1101", name: "Chair", slug: "chair", category: "furniture", w: 1, h: 1 }];
const ROOMS: Room[] = [{ w: 6, h: 6, items: [{ id: "1101", x: 2, y: 3, turn: 1 }] }];

describe("planner backdrop in share links", () => {
  const catalog = catalogOf(PIECES);

  it("opens an old link without the field exactly as before", () => {
    const params = new URLSearchParams();
    writePlanParams(params, ROOMS);
    const search = `?${params}`;
    expect(planFromSearch(search, catalog)).toEqual(ROOMS);
    expect(backdropFromSearch(search)).toBeNull();
  });

  it("round-trips the background next to the layout", () => {
    const params = new URLSearchParams();
    writePlanParams(params, ROOMS);
    writeBackdropParam(params, "night");
    const search = `?${params}`;
    expect(params.get(BACKDROP_PARAM)).toBe("night");
    expect(backdropFromSearch(search)).toBe("night");
    expect(planFromSearch(search, catalog)).toEqual(ROOMS);
  });

  it("drops the field when nothing is chosen and ignores unknown values", () => {
    const params = new URLSearchParams("bg=night");
    writeBackdropParam(params, null);
    expect(params.has(BACKDROP_PARAM)).toBe(false);
    expect(backdropFromSearch("?bg=lava")).toBeNull();
  });
});
