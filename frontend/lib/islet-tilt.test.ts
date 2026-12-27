import { describe, expect, it } from "vitest";
import { BADGE_RISE, SPOT_RISE, badgeHeads, headOf, headRoom, tiltedPlaces, tiltedWidth } from "./islet-tilt";
import type { TiltedIsletMap } from "@/types/game-data";

const map: TiltedIsletMap = {
  art: { light: "", dark: "" },
  art2x: { light: "", dark: "" },
  size: { w: 400, h: 200 },
  left: { x: 0.1, z: 0, at: 0 },
  top: { x: 0, y: -0.2, z: -0.1, at: 1 },
  sight: { x: 0, z: -1 },
  ground: { cell: 1, minX: 0, minZ: 0, heights: [0, 1, 3], rows: ["10a", "4a2c4a", "10a", ".9b"] },
};
const place = tiltedPlaces(map);

describe("places on the tilted map", () => {
  it("lifts a place by the height of the ground under it", () => {
    const low = place({ x: 5.5, z: 2.5 });
    const high = place({ x: 5.5, z: 3.5 });
    expect(low.at.left).toBeCloseTo(0.55);
    expect(low.at.top).toBeCloseTo(0.75);
    expect(high.at.top).toBeCloseTo(1 - 0.35 - 0.2);
  });

  it("reads repeated and single squares in a row, and treats a gap as level ground", () => {
    expect(place({ x: 4.5, z: 1.5 }).at.top).toBeCloseTo(1 - 0.15 - 0.6);
    expect(place({ x: 3.9, z: 1.5 }).at.top).toBeCloseTo(0.85);
    expect(place({ x: 0.5, z: 3.5 }).at.top).toBeCloseTo(0.65);
    expect(place({ x: -4, z: 40 })).toEqual({ at: { left: -0.4, top: expect.closeTo(-3) }, behind: false });
  });

  it("says a place is behind ground that rises between it and the viewer, and only then", () => {
    expect(place({ x: 5.5, z: 2.5 }).behind).toBe(true);
    expect(place({ x: 2.5, z: 2.5 }).behind).toBe(false);
    expect(place({ x: 5.5, z: 0.5 }).behind).toBe(false);
    expect(place({ x: 5.5, z: 1.5 }).behind).toBe(false);
  });

  it("sees over a wall from far enough away or high enough up", () => {
    const wide = tiltedPlaces({ ...map, ground: { ...map.ground, rows: ["1c", "1a", "1a", "1a", "1a", "1b"] } });
    expect([1.5, 2.5, 3.5, 4.5, 5.5].map((z) => wide({ x: 0.5, z }).behind)).toEqual([true, true, true, false, false]);
  });
});

describe("pins on the tilted map", () => {
  const seen = { at: { left: 0.5, top: 0.5 }, behind: false };
  const behind = { ...seen, behind: true };

  it("stand straight above their place, higher when the place is behind a wall", () => {
    expect(headOf(seen, 200)).toEqual({ left: 0.5, top: 0.5 - SPOT_RISE.seen / 200 });
    expect(headOf(behind, 200).top).toBeLessThan(headOf(seen, 200).top);
  });

  it("push crowded badges apart and leave a lone one upright", () => {
    expect(badgeHeads(map, [seen])).toEqual([{ x: 0, y: -BADGE_RISE.seen }]);
    const [one, two] = badgeHeads(map, [seen, seen]);
    expect(Math.hypot(one.x - two.x, one.y - two.y)).toBeCloseTo(16, 0);
  });

  it("get room above the picture only when one would leave it", () => {
    expect(headRoom(map, [seen], [seen])).toBe(0);
    expect(headRoom(map, [seen, { ...behind, at: { left: 0.5, top: 0 } }], [])).toBeGreaterThanOrEqual(SPOT_RISE.behind);
  });
});

describe("the size of the tilted map", () => {
  it("fills 440 pixels one way and never passes it the other way", () => {
    expect(tiltedWidth(map)).toBe(440);
    expect(tiltedWidth({ size: { w: 200, h: 400 } })).toBe(220);
  });
});
