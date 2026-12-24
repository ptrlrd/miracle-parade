import { describe, expect, it } from "vitest";
import type { Motion } from "@/app/components/model/character-scene";
import { CARD_FIGURE_VIEW, poseReady, stillMotion } from "./passport-still";

const playing: Motion = {
  clip: { id: "idle", file: "idle.glb" } as Motion["clip"],
  rest: null,
  still: null,
  handheldVisible: true,
  playing: true,
};

describe("the still pose for the card", () => {
  it("never plays a clip, so the arms are never at the clip's first frame", () => {
    const still = stillMotion(playing);
    expect(still).toMatchObject({ clip: null, rest: null, playing: false, handheldVisible: true });
  });

  it("has nothing to pose until the actions are known", () => {
    expect(stillMotion(null)).toBeNull();
  });

  it("allows a snapshot only once the stage is ready with a still pose", () => {
    const still = stillMotion(playing);
    expect(poseReady("ready", still)).toBe(true);
    expect(poseReady("loading", still)).toBe(false);
    expect(poseReady("ready", null)).toBe(false);
    expect(poseReady("ready", playing)).toBe(false);
  });

  it("frames the figure larger than the default view", () => {
    expect(CARD_FIGURE_VIEW.zoom).toBeLessThan(1);
  });
});
