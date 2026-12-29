import { describe, expect, it } from "vitest";
import { DRESS_CHARACTERS } from "./dress-roster";
import {
  frameOf,
  makeRecipe,
  readRecipe,
  readView,
  recipeBackground,
  recipeNeighbor,
  recipeToSave,
  viewOf,
  type PhotoRecipe,
} from "./passport-recipe";

const VIEW = { turn: 0.4, tilt: 1.5, zoom: 0.8, x: 0.01, y: -0.02, z: 0 };
const RECIPE: PhotoRecipe = { v: 1, bg: "meadow", pose: "wave", at: 1.25, view: VIEW };

describe("reading a recipe", () => {
  it("round trips through JSON", () => {
    expect(readRecipe(JSON.parse(JSON.stringify(RECIPE)), DRESS_CHARACTERS)).toEqual(RECIPE);
    expect(readRecipe({ ...RECIPE, pose: null }, DRESS_CHARACTERS)).toEqual({ ...RECIPE, pose: null });
  });

  it("rejects what the server would reject", () => {
    const broken: unknown[] = [
      null,
      "recipe",
      [],
      { ...RECIPE, v: 2 },
      { ...RECIPE, bg: "Not A Background" },
      { ...RECIPE, pose: "wave; drop" },
      { ...RECIPE, pose: "x".repeat(81) },
      { ...RECIPE, pose: undefined },
      { ...RECIPE, at: -1 },
      { ...RECIPE, at: 601 },
      { ...RECIPE, at: Number.NaN },
      { ...RECIPE, view: null },
      { ...RECIPE, view: { ...VIEW, zoom: 0 } },
      { ...RECIPE, view: { ...VIEW, tilt: 4 } },
      { ...RECIPE, view: { ...VIEW, x: Number.POSITIVE_INFINITY } },
      { ...RECIPE, view: { ...VIEW, y: "0" } },
      { ...RECIPE, view: { turn: 0, tilt: 1 } },
    ];
    for (const value of broken) expect(readRecipe(value, DRESS_CHARACTERS)).toBeNull();
  });

  it("drops fields it does not know", () => {
    expect(readRecipe({ ...RECIPE, extra: 1, view: { ...VIEW, extra: 1 } }, DRESS_CHARACTERS)).toEqual(RECIPE);
  });

  it("falls back to the default background for an id this site no longer has", () => {
    expect(recipeBackground(RECIPE)).toBe("meadow");
    expect(recipeBackground({ ...RECIPE, bg: "retired" })).toBe("sky");
  });

  it("reads a bare view", () => {
    expect(readView(VIEW)).toEqual(VIEW);
    expect(readView({ ...VIEW, turn: 9 })).toBeNull();
  });
});

describe("making a recipe", () => {
  it("rounds the numbers and keeps a menu pose", () => {
    const made = makeRecipe({
      offered: DRESS_CHARACTERS,
      background: "night",
      pose: "wave",
      at: 1.2345678,
      view: { ...VIEW, turn: 0.123456789 },
    });
    expect(made).toEqual({ ...RECIPE, bg: "night", at: 1.23457, view: { ...VIEW, turn: 0.12346 } });
  });

  it("uses time zero when nothing was playing and no pose for an idle shot", () => {
    expect(makeRecipe({ offered: DRESS_CHARACTERS, background: "sky", pose: null, at: null, view: VIEW })).toMatchObject({
      pose: null,
      at: 0,
    });
  });

  it("refuses a view that cannot be stored", () => {
    expect(makeRecipe({ offered: DRESS_CHARACTERS, background: "sky", pose: null, at: 0, view: { ...VIEW, zoom: Number.NaN } })).toBeNull();
    expect(makeRecipe({ offered: DRESS_CHARACTERS, background: "sky", pose: "bad pose", at: 0, view: VIEW })?.pose).toBeNull();
  });
});

describe("the camera frame", () => {
  const fit = { center: [0.1, 0.9, -0.05] as const, distance: 3.2 };

  it("returns the same camera after a round trip", () => {
    const frame = frameOf(VIEW, fit);
    const back = viewOf(frame, fit);
    for (const key of Object.keys(VIEW) as (keyof typeof VIEW)[]) {
      expect(back[key]).toBeCloseTo(VIEW[key], 9);
    }
  });

  it("keeps the same framing relative to a differently sized character", () => {
    const small = frameOf(VIEW, fit);
    const taller = frameOf(VIEW, { center: [0.1, 1.1, -0.05], distance: 4 });
    expect(taller.distance / small.distance).toBeCloseTo(4 / 3.2, 9);
    expect(taller.direction).toEqual(small.direction);
    expect(taller.target[1] - 1.1).toBeCloseTo(((small.target[1] - 0.9) / 3.2) * 4, 9);
  });

  it("reads the direction the way the stage turns", () => {
    const view = viewOf({ target: fit.center, direction: [0, 0, 2], distance: 3.2 }, fit);
    expect(view.turn).toBeCloseTo(0, 9);
    expect(view.tilt).toBeCloseTo(Math.PI / 2, 9);
    expect(view.zoom).toBeCloseTo(1, 9);
    const side = viewOf({ target: fit.center, direction: [1, 0, 0], distance: 3.2 }, fit);
    expect(side.turn).toBeCloseTo(Math.PI / 2, 9);
  });
});

describe("a recipe of a neighbor", () => {
  const LOOK = { pieces: { top: 60372, hair: 60386 }, skin: "1" };
  const NEIGHBOR: PhotoRecipe = { ...RECIPE, who: "yunguo", look: LOOK };

  it("keeps who it was and what they wear through JSON", () => {
    expect(readRecipe(JSON.parse(JSON.stringify(NEIGHBOR)), DRESS_CHARACTERS)).toEqual(NEIGHBOR);
    expect(recipeNeighbor(NEIGHBOR)).toEqual({ who: "yunguo", look: LOOK, pose: "wave", view: VIEW, at: 1.25 });
  });

  it("is never read as the player's own recipe when only half of it is valid", () => {
    expect(readRecipe({ ...RECIPE, who: "yunguo" }, DRESS_CHARACTERS)).toBeNull();
    expect(readRecipe({ ...RECIPE, look: LOOK }, DRESS_CHARACTERS)).toBeNull();
    expect(readRecipe({ ...NEIGHBOR, who: "nobody" }, DRESS_CHARACTERS)).toBeNull();
    expect(readRecipe({ ...NEIGHBOR, look: "worn" }, DRESS_CHARACTERS)).toBeNull();
  });

  it("accepts a neighbor in the outfit they were given", () => {
    expect(readRecipe({ ...RECIPE, who: "glenn", look: { pieces: {} } }, DRESS_CHARACTERS)).toMatchObject({ who: "glenn" });
  });

  it("is told apart from the player's recipe", () => {
    expect(recipeNeighbor(RECIPE)).toBeNull();
    expect(recipeNeighbor(null)).toBeNull();
  });

  it("is never left off a neighbor's photo, whatever is missing", () => {
    const input = { background: "meadow", pose: "wave", at: 1.25, view: VIEW } as const;
    const neighbor = { who: "yunguo", look: LOOK };
    expect(recipeToSave({ ...input, neighbor, offered: DRESS_CHARACTERS })).toEqual(NEIGHBOR);
    expect(() => recipeToSave({ ...input, neighbor, offered: [] })).toThrow();
    expect(() => recipeToSave({ ...input, neighbor, view: null, offered: DRESS_CHARACTERS })).toThrow();
    expect(recipeToSave({ ...input, neighbor: null, offered: [] })).toEqual(RECIPE);
    expect(recipeToSave({ ...input, neighbor: null, view: null, offered: [] })).toBeNull();
  });

  it("is made with the neighbor attached", () => {
    const made = makeRecipe({
      offered: DRESS_CHARACTERS,
      background: "meadow",
      pose: "wave",
      at: 1.25,
      view: VIEW,
      neighbor: { who: "yunguo", look: LOOK },
    });
    expect(made).toEqual(NEIGHBOR);
    expect(makeRecipe({ offered: DRESS_CHARACTERS, background: "meadow", pose: "wave", at: 1.25, view: VIEW })).toEqual(RECIPE);
  });
});
