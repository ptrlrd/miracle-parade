import { describe, expect, it } from "vitest";
import {
  besidePuzzles,
  isInside,
  moved,
  orderedSpots,
  positionOf,
  shareOf,
  shownWidth,
  spotTargets,
  spread,
  spreadShares,
  turnedSize,
  worldAt,
  type MapGround,
} from "./islet-map";
import { distance, polygonContains } from "./voyage-hit";
import type { IsletMarker } from "@/types/game-data";

const orchard: MapGround = {
  size: { w: 422, h: 412 },
  world: { minX: -14.075, maxX: 12.3, minZ: -15.875, maxZ: 9.875 },
  pixelsPerUnit: 16,
};
const garden: MapGround = {
  size: { w: 220, h: 288 },
  world: { minX: -6.875, maxX: 6.875, minZ: -13.525, maxZ: 4.475 },
  pixelsPerUnit: 16,
};
const claypot: MapGround = {
  size: { w: 451, h: 489 },
  world: { minX: -16.475, maxX: 11.712, minZ: -18.887, maxZ: 11.675 },
  pixelsPerUnit: 16,
};
const marker = (type: IsletMarker["type"], x: number, z: number): IsletMarker => ({ type, x, z, sure: true });

describe("islet map size", () => {
  it("never passes 440 pixels either way and never blows a small map up past 1.6 times", () => {
    expect(shownWidth(orchard, 0)).toBe(440);
    expect(shownWidth(garden, 0)).toBe(336);
    expect(shownWidth({ size: { w: 200, h: 100 } }, 0)).toBe(320);
  });

  it("swaps the sides after a quarter turn and grows the box in between", () => {
    const quarter = turnedSize(garden, 90);
    expect([Math.round(quarter.w), Math.round(quarter.h)]).toEqual([288, 220]);
    expect(turnedSize(garden, 45).w).toBeCloseTo((220 + 288) * Math.SQRT1_2);
  });
});

describe("places on the map", () => {
  it("puts the smallest x on the left and the largest z on top", () => {
    const share = shareOf(orchard, 0, { x: -5.65, z: -5.73 });
    expect(share.left * 422).toBeCloseTo(134.8);
    expect(share.top * 412).toBeCloseTo(249.68);
  });

  it("turns clockwise: the top edge ends up on the right after a quarter turn", () => {
    const top = { x: (orchard.world.minX + orchard.world.maxX) / 2, z: orchard.world.maxZ };
    expect(shareOf(orchard, 0, top).top).toBeCloseTo(0);
    expect(shareOf(orchard, 90, top).left).toBeCloseTo(1, 2);
    expect(shareOf(orchard, 90, top).top).toBeCloseTo(0.5, 2);
  });

  it("reads a tap back to the same place at any angle", () => {
    for (const degrees of [0, 15, 90, 135, 270, 345]) {
      const found = worldAt(orchard, degrees, shareOf(orchard, degrees, { x: 3.25, z: -8.5 }));
      expect(found).toEqual({ x: 3.25, z: -8.5 });
    }
  });

  it("knows a corner of the turned box that is off the drawing", () => {
    expect(isInside(orchard, worldAt(orchard, 45, { left: 0.02, top: 0.02 }))).toBe(false);
    expect(isInside(orchard, worldAt(orchard, 0, { left: 0.02, top: 0.02 }))).toBe(true);
  });

  it("names the ninth of the turned map a spot is in", () => {
    const spot = { x: -13, z: 9 };
    expect(positionOf(orchard, 0, spot)).toBe("upperLeft");
    expect(positionOf(orchard, 90, spot)).toBe("upperRight");
    expect(positionOf(orchard, 180, spot)).toBe("lowerRight");
    expect(positionOf(orchard, 0, { x: -0.9, z: -3 })).toBe("middle");
  });

  it("moves along the screen, not along the ground, and stops at the edge", () => {
    const from = { x: 0, z: 0 };
    expect(moved(orchard, 0, from, 0.25, 0)).toEqual({ x: 0.25, z: 0 });
    expect(moved(orchard, 90, from, 0.25, 0)).toEqual({ x: 0, z: 0.25 });
    const before = shareOf(orchard, 90, from);
    const after = shareOf(orchard, 90, moved(orchard, 90, from, 1, 0));
    expect(after.left).toBeGreaterThan(before.left);
    expect(after.top).toBeCloseTo(before.top);
    expect(moved(orchard, 0, { x: 12.2, z: 0 }, 1, 0).x).toBe(12.3);
  });
});

describe("spots on the map", () => {
  it("lists stars, chests, the Neighbor, then puzzle spots, each from the top down", () => {
    const spots = [
      marker("puzzle", 0, 9),
      marker("neighbor", 0, 8),
      marker("star", 0, -9),
      marker("chest", 0, 7),
      marker("star", 0, 5),
    ];
    expect(orderedSpots(orchard, 0, spots).map(({ type, z }) => [type, z])).toEqual([
      ["star", 5],
      ["star", -9],
      ["chest", 7],
      ["neighbor", 8],
      ["puzzle", 9],
    ]);
    expect(orderedSpots(orchard, 180, spots)[0].z).toBe(-9);
  });

  it("gives the four Claypot spots a whole 44 pixel target each at 360", () => {
    const spots = [
      [-4.5, -3.9],
      [-4.5, 6.3],
      [0.3, -3.9],
      [0.3, 6.3],
    ].map(([x, z], at) => ({ id: `puzzle-${at + 1}`, at: shareOf(claypot, 0, { x, z }) }));
    const areas = spotTargets(spots, 324, (324 * 489) / 451);
    for (const area of areas.values()) {
      expect(area.rect.right - area.rect.left).toBeCloseTo(44);
      expect(area.polygon).toHaveLength(4);
    }
  });

  it("lets the closer spot win where two targets overlap", () => {
    const areas = spotTargets(
      [
        { id: "a", at: { left: 0.5, top: 0.5 } },
        { id: "b", at: { left: 0.55, top: 0.5 } },
      ],
      400,
      400,
    );
    const nearA = { x: 205, y: 200 };
    const nearB = { x: 215, y: 200 };
    expect(polygonContains(areas.get("a")!.polygon, nearA)).toBe(true);
    expect(polygonContains(areas.get("b")!.polygon, nearA)).toBe(false);
    expect(polygonContains(areas.get("b")!.polygon, nearB)).toBe(true);
  });

  it("keeps a target near the edge from widening the page", () => {
    const area = spotTargets([{ id: "a", at: { left: 1, top: 0.5 } }], 324, 324).get("a")!;
    expect(area.rect.right).toBe(340);
  });
});

describe("the order of spots on a tilted map", () => {
  it("follows where each spot is drawn, not where it lies on the ground", () => {
    const spots = [marker("star", -5, 5), marker("star", 5, 4)];
    expect(orderedSpots(orchard, 0, spots)).toEqual(spots);
    expect(orderedSpots(orchard, 0, spots, ({ x }) => ({ left: 0, top: -x }))).toEqual([spots[1], spots[0]]);
  });
});

describe("spots that wait for the puzzle help", () => {
  const spot = (id: string, type: IsletMarker["type"], left: number, top = 0.5) => ({ id, type, at: { left, top } });
  const pixels = (a: { at: { left: number; top: number } }, b: { at: { left: number; top: number } }) =>
    Math.hypot((a.at.left - b.at.left) * 360, (a.at.top - b.at.top) * 390);

  it("moves a covered star off its puzzle spot, away from the middle, and leaves the puzzle spot in place", () => {
    const puzzles = [spot("p1", "puzzle", 0.42), spot("p2", "puzzle", 0.6)];
    const out = besidePuzzles([spot("s1", "star", 0.42, 0.51), spot("s2", "star", 0.6, 0.49), ...puzzles], 360, 390);
    expect(out.slice(2)).toEqual(puzzles);
    expect(out[0].at.left).toBeLessThan(0.42);
    expect(out[1].at.left).toBeGreaterThan(0.6);
    for (let a = 0; a < out.length; a += 1) {
      for (let b = a + 1; b < out.length; b += 1) expect(pixels(out[a], out[b])).toBeGreaterThan(33.9);
    }
  });

  it("turns toward the middle when the star would leave the map, and never moves one with room", () => {
    const edge = besidePuzzles([spot("s1", "star", 0.02), spot("p1", "puzzle", 0.02)], 360, 390);
    expect(edge[0].at.left).toBeGreaterThan(0.1);
    const roomy = [spot("s1", "star", 0.2), spot("p1", "puzzle", 0.8)];
    expect(besidePuzzles(roomy, 360, 390)).toEqual(roomy);
  });
});

describe("crowded landmarks", () => {
  it("pushes badges apart until 16 pixels separate them and leaves the rest alone", () => {
    const out = spread([{ x: 10, y: 10 }, { x: 17, y: 10 }, { x: 10, y: 10 }, { x: 200, y: 50 }], 16);
    for (let a = 0; a < out.length; a += 1) {
      for (let b = a + 1; b < out.length; b += 1) expect(distance(out[a], out[b])).toBeGreaterThanOrEqual(15.9);
    }
    expect(out[3]).toEqual({ x: 200, y: 50 });
  });

  it("does not move landmarks that already have room", () => {
    const places = [
      { x: -10, z: 0 },
      { x: 10, z: 0 },
    ];
    const shares = spreadShares(orchard, 0, places);
    places.forEach((place, at) => expect(shares[at].left).toBeCloseTo(shareOf(orchard, 0, place).left));
  });
});
