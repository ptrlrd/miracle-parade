import { describe, expect, it } from "vitest";
import {
  isUnmovedStageView,
  portraitViewOf,
  readMoment,
  readViewParam,
  stageViewOf,
  viewParam,
} from "./passport-view";
import { NEIGHBOR_FIGURE_VIEW } from "./passport-still";
import { NEIGHBOR_STUDIO_FRAMING } from "./stage-framing";

const DEGREE = Math.PI / 180;
const STAGE_DEFAULT = { turn: 16 * DEGREE, tilt: 86 * DEGREE, zoom: 1, x: 0, y: 0, z: 0 };

describe("turning a stage camera into a portrait view", () => {
  it("uses the good default framing when the camera was never moved", () => {
    expect(isUnmovedStageView(STAGE_DEFAULT)).toBe(true);
    expect(portraitViewOf(STAGE_DEFAULT)).toEqual(NEIGHBOR_FIGURE_VIEW);
    expect(portraitViewOf(null)).toEqual(NEIGHBOR_FIGURE_VIEW);
  });

  it("keeps turn and tilt exactly, from the front, the side or behind", () => {
    for (const turn of [60 * DEGREE, Math.PI, -Math.PI / 2]) {
      const shown = portraitViewOf({ ...STAGE_DEFAULT, turn, zoom: 0.6 });
      expect(shown.turn).toBeCloseTo(turn, 4);
      expect(shown.tilt).toBeCloseTo(STAGE_DEFAULT.tilt, 4);
    }
  });

  it("keeps a close-up close and a full body full, scaled to the portrait frame", () => {
    const close = portraitViewOf({ ...STAGE_DEFAULT, turn: 1, zoom: 0.3 });
    const wide = portraitViewOf({ ...STAGE_DEFAULT, turn: 1, zoom: 1.4 });
    expect(close.zoom).toBeLessThan(wide.zoom);
    expect(close.zoom).toBeCloseTo(0.3 * NEIGHBOR_FIGURE_VIEW.zoom, 3);
  });

  it("keeps the view inside what the server accepts and the character inside the frame", () => {
    const far = portraitViewOf({ turn: 1, tilt: 1, zoom: 5, x: 9, y: -9, z: 9 });
    expect(far.zoom).toBeLessThanOrEqual(5);
    expect(Math.abs(far.x)).toBeLessThanOrEqual(0.6);
    expect(Math.abs(far.y)).toBeLessThanOrEqual(0.6);
    expect(Math.abs(far.z)).toBeLessThanOrEqual(0.6);
    expect(portraitViewOf({ ...STAGE_DEFAULT, turn: 1, zoom: 0.01 }).zoom).toBeGreaterThanOrEqual(0.05);
  });

  it("goes back to the stage the same way it came", () => {
    const stage = { turn: 1.1, tilt: 1.3, zoom: 0.5, x: 0.1, y: 0.2, z: 0 };
    const back = stageViewOf(portraitViewOf(stage));
    expect(back.zoom).toBeCloseTo(0.5, 3);
    expect(back.turn).toBeCloseTo(1.1, 4);
  });

  it("knows the straighter starting view of a Neighbor, and does not mistake it for the player's", () => {
    const start = { ...STAGE_DEFAULT, turn: NEIGHBOR_STUDIO_FRAMING.turn * DEGREE };
    expect(isUnmovedStageView(start, true)).toBe(true);
    expect(portraitViewOf(start, true)).toEqual(NEIGHBOR_FIGURE_VIEW);
    expect(isUnmovedStageView(STAGE_DEFAULT, true)).toBe(false);
    expect(isUnmovedStageView(start)).toBe(false);
  });

  it("keeps a Neighbor the same size in the portrait although the studio stands closer", () => {
    const stage = { turn: 1.1, tilt: 1.3, zoom: 0.5, x: 0.1, y: 0.2, z: 0 };
    const portrait = portraitViewOf(stage, true);
    expect(portrait.zoom).toBeLessThan(portraitViewOf(stage).zoom);
    const back = stageViewOf(portrait, true);
    expect(back.zoom).toBeCloseTo(0.5, 3);
    expect(back.x).toBeCloseTo(0.1, 3);
    expect(back.y).toBeCloseTo(0.2, 3);
  });
});

describe("a view in an address", () => {
  it("round trips", () => {
    const view = { turn: 1.05, tilt: 1.4, zoom: 0.7, x: 0.02, y: -0.1, z: 0 };
    expect(readViewParam(viewParam(view))).toEqual(view);
  });

  it("refuses missing, short, non numeric and out of range text", () => {
    for (const text of [null, undefined, "", "1,2,3", "a,b,c,d,e,f", "1,1,0,0,0,0", "9,1,1,0,0,0", "1,1,1,0,0,0,0"]) {
      expect(readViewParam(text)).toBeNull();
    }
  });

  it("reads a moment only inside the limits", () => {
    expect(readMoment(1.23456789)).toBe(1.23457);
    for (const at of [-1, 601, Number.NaN, "1", null, undefined]) expect(readMoment(at)).toBeNull();
  });
});
