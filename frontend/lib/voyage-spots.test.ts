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

  it("returns null for unknown zones and ids", () => {
    expect(voyageSpot("hexia-h83", 3)).toBeNull();
    expect(voyageSpot("season-of-snowfall-h84", 999)).toBeNull();
    expect(voyageSpot("season-of-snowfall-h84", null)).toBeNull();
    expect(voyageSpot("season-of-snowfall-h84", 3)).toEqual([0.3791, 0.7707]);
  });

  it("tells zones with measured spots from the rest", () => {
    expect(hasMeasuredSpots("season-of-snowfall-h84")).toBe(true);
    expect(hasMeasuredSpots("hexia-h83")).toBe(false);
    expect(hasMeasuredSpots("toString")).toBe(false);
  });
});
