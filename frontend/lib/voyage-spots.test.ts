import { describe, expect, it } from "vitest";
import { hasMeasuredSpots, VOYAGE_SPOTS, voyageSpot } from "./voyage-spots";

describe("voyage spots", () => {
  it("keeps every position inside the map", () => {
    for (const spots of Object.values(VOYAGE_SPOTS))
      for (const [x, y] of Object.values(spots)) {
        expect(x).toBeGreaterThan(0);
        expect(x).toBeLessThan(1);
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(1);
      }
  });

  it("never places two islets of a zone on the same spot", () => {
    for (const spots of Object.values(VOYAGE_SPOTS)) {
      const keys = Object.values(spots).map(([x, y]) => `${x},${y}`);
      expect(new Set(keys).size).toBe(keys.length);
    }
  });

  it("pins all twelve Taffeh islets", () => {
    const pinned = Object.keys(VOYAGE_SPOTS["taffeh-t31"]).map(Number).sort((a, b) => a - b);
    expect(pinned).toEqual([33, 35, 38, 41, 42, 47, 51, 75, 89, 94, 121, 129]);
    expect(voyageSpot("taffeh-t31", 47)).toEqual([0.468, 0.258]);
    expect(voyageSpot("taffeh-t31", 38)).toEqual([0.627, 0.253]);
    expect(voyageSpot("taffeh-t31", 41)).toEqual([0.665, 0.361]);
  });

  it("pins all twelve Hexia islets", () => {
    expect(Object.keys(VOYAGE_SPOTS["hexia-h83"]).map(Number)).toEqual([9, 10, 16, 21, 24, 28, 31, 67, 87, 97, 117, 125]);
    expect(voyageSpot("hexia-h83", 10)).toEqual([0.428, 0.418]);
    expect(voyageSpot("hexia-h83", 9)).toEqual([0.699, 0.618]);
  });

  it("returns null for unknown zones and ids", () => {
    expect(voyageSpot("hexia-h83", 3)).toBeNull();
    expect(voyageSpot("season-of-snowfall-h84", 999)).toBeNull();
    expect(voyageSpot("season-of-snowfall-h84", null)).toBeNull();
    expect(voyageSpot("season-of-snowfall-h84", 3)).toEqual([0.3791, 0.7707]);
  });

  it("tells zones with measured spots from the rest", () => {
    expect(hasMeasuredSpots("season-of-snowfall-h84")).toBe(true);
    expect(hasMeasuredSpots("taffeh-t31")).toBe(true);
    expect(hasMeasuredSpots("hexia-h83")).toBe(true);
    expect(hasMeasuredSpots("toString")).toBe(false);
  });
});
