import { describe, expect, it } from "vitest";
import {
  CHOOSER_DISTANCE,
  HIT_SIZE,
  clusterSpots,
  distance,
  hitAreas,
  nearestArea,
  overlapArea,
  placeLabels,
  polygonContains,
  readingOrder,
  rectsOverlap,
  squareAround,
  type LabelMetrics,
  type Placed,
  type Spot,
} from "./voyage-hit";

const metrics: LabelMetrics = {
  fontPx: 13.5,
  iconPx: 36,
  maxWidth: 80,
  measure: (text) => text.length * 7,
};

function spot(id: string, x: number, y: number): Spot {
  return { id, text: id, x, y };
}

function place(spots: Spot[], width = 300, height = 300): Placed[] {
  return placeLabels(spots, width, height, metrics);
}

describe("overlap detection", () => {
  it("reports overlapping and separate rectangles", () => {
    const a = squareAround({ x: 50, y: 50 }, 44);
    expect(rectsOverlap(a, squareAround({ x: 80, y: 50 }, 44))).toBe(true);
    expect(rectsOverlap(a, squareAround({ x: 94, y: 50 }, 44))).toBe(false);
    expect(overlapArea(a, squareAround({ x: 72, y: 50 }, 44))).toBe(22 * 44);
  });
});

describe("hit areas", () => {
  const near = place([spot("Left", 0.4, 0.5), spot("Right", 0.55, 0.5), spot("Far", 0.9, 0.9)]);
  const areas = hitAreas(near);

  it("gives every islet an area holding its center and a box of at least the touch size", () => {
    for (const area of areas) {
      for (const member of area.members) {
        expect(polygonContains(area.polygon, member.center)).toBe(true);
      }
      expect(area.rect.right - area.rect.left).toBeGreaterThanOrEqual(HIT_SIZE);
      expect(area.rect.bottom - area.rect.top).toBeGreaterThanOrEqual(HIT_SIZE);
    }
  });

  it("never lets two hit areas share a point", () => {
    for (let x = 0; x < 300; x += 3) {
      for (let y = 0; y < 300; y += 3) {
        const owners = areas.filter((area) => polygonContains(area.polygon, { x: x + 0.37, y: y + 0.61 }));
        expect(owners.length).toBeLessThanOrEqual(1);
      }
    }
  });

  it("sends a tap to the nearest center", () => {
    for (let x = 0; x < 300; x += 7) {
      for (let y = 0; y < 300; y += 7) {
        const point = { x: x + 0.37, y: y + 0.61 };
        const owner = areas.find((area) => polygonContains(area.polygon, point));
        if (!owner) continue;
        expect(owner).toBe(nearestArea(point, areas));
      }
    }
  });

  it("keeps the area of an isolated islet whole", () => {
    const far = areas.find((area) => area.members[0].id === "Far");
    expect(far?.polygon).toHaveLength(4);
  });
});

describe("chooser threshold", () => {
  it("merges islets whose centers are closer than the threshold", () => {
    const placed = place([spot("A", 0.5, 0.5), spot("B", 0.5 + 20 / 300, 0.5), spot("C", 0.9, 0.1)]);
    const groups = clusterSpots(placed, CHOOSER_DISTANCE);
    expect(groups.map((group) => group.length).sort()).toEqual([1, 2]);
    const merged = hitAreas(placed).find((area) => area.members.length === 2);
    expect(merged?.members.map((member) => member.id).sort()).toEqual(["A", "B"]);
  });

  it("keeps islets apart at or beyond the threshold", () => {
    const gap = CHOOSER_DISTANCE / 300;
    const placed = place([spot("A", 0.5, 0.5), spot("B", 0.5 + gap, 0.5)]);
    expect(distance(placed[0].center, placed[1].center)).toBeGreaterThanOrEqual(CHOOSER_DISTANCE);
    expect(hitAreas(placed).every((area) => area.members.length === 1)).toBe(true);
  });

  it("chains close islets into one group", () => {
    const placed = place([spot("A", 0.2, 0.5), spot("B", 0.2 + 25 / 300, 0.5), spot("C", 0.2 + 50 / 300, 0.5)]);
    expect(clusterSpots(placed, CHOOSER_DISTANCE)).toHaveLength(1);
  });
});

describe("label placement", () => {
  it("is deterministic", () => {
    const spots = [spot("One", 0.3, 0.3), spot("Two", 0.4, 0.34), spot("Three", 0.35, 0.45)];
    expect(place(spots).map((item) => item.side)).toEqual(place(spots).map((item) => item.side));
  });

  it("keeps labels apart when there is room", () => {
    const placed = place([spot("North", 0.5, 0.3), spot("South", 0.5, 0.42), spot("East", 0.65, 0.36)]);
    for (let a = 0; a < placed.length; a += 1)
      for (let b = a + 1; b < placed.length; b += 1)
        expect(rectsOverlap(placed[a].label, placed[b].label)).toBe(false);
  });

  it("keeps labels inside the map", () => {
    const placed = place([spot("Corner", 0.02, 0.02), spot("Edge", 0.98, 0.5)]);
    for (const item of placed) {
      expect(item.label.left).toBeGreaterThanOrEqual(0);
      expect(item.label.right).toBeLessThanOrEqual(300);
      expect(item.label.top).toBeGreaterThanOrEqual(0);
    }
  });

  it("does not move the icon when the label moves", () => {
    const placed = place([spot("Solo", 0.5, 0.5)]);
    const crowded = place([spot("Solo", 0.5, 0.5), spot("Below", 0.5, 0.58)]);
    const alone = placed[0].center;
    const near = crowded.find((item) => item.id === "Solo")?.center;
    expect(near).toEqual(alone);
  });
});

describe("reading order", () => {
  it("reads rows top to bottom and each row left to right", () => {
    const items = [
      { id: "c", center: { x: 10, y: 100 } },
      { id: "b", center: { x: 90, y: 20 } },
      { id: "a", center: { x: 20, y: 30 } },
      { id: "d", center: { x: 80, y: 105 } },
    ];
    expect(readingOrder(items).map((item) => item.id)).toEqual(["a", "b", "c", "d"]);
  });
});

describe("label placement against icons", () => {
  const phone: LabelMetrics = { fontPx: 13.5, iconPx: 36, maxWidth: 94, measure: (text) => text.length * 7.2 };

  function seeded(seed: number): () => number {
    let state = seed;
    return () => {
      state = (state * 1664525 + 1013904223) % 4294967296;
      return state / 4294967296;
    };
  }

  function scene(seed: number, count: number): Spot[] {
    const next = seeded(seed);
    const names = ["Pinespring", "Reef", "Waterwheel", "Night Bamboo", "Garlic Garden", "Lakeheart", "Seaside", "Cabin"];
    return Array.from({ length: count }, (_, at) => spot(`${names[at % names.length]}${at}`, 0.06 + next() * 0.88, 0.08 + next() * 0.84));
  }

  it("never puts a label over its own icon", () => {
    for (let seed = 1; seed <= 60; seed += 1) {
      const placed = placeLabels(scene(seed, 4 + (seed % 9)), 360, 420, phone);
      for (const item of placed) {
        expect(overlapArea(item.label, squareAround(item.center, phone.iconPx)), `seed ${seed} ${item.id} ${item.side}`).toBe(0);
      }
    }
  });

  it("keeps a lone label at the left edge clear of its icon", () => {
    const placed = placeLabels([spot("Pinespring", 0.04, 0.5)], 360, 420, phone);
    expect(overlapArea(placed[0].label, squareAround(placed[0].center, phone.iconPx))).toBe(0);
  });

  it("never puts a label over another icon when the islets are spread out", () => {
    const spread = [spot("Pinespring", 0.2, 0.2), spot("Reef", 0.7, 0.25), spot("Cabin", 0.3, 0.7), spot("Seaside", 0.75, 0.75)];
    const placed = placeLabels(spread, 360, 420, phone);
    for (const item of placed)
      for (const other of placed)
        if (other.id !== item.id) expect(overlapArea(item.label, squareAround(other.center, phone.iconPx))).toBe(0);
  });
});

describe("label placement on a Snowfall-shaped map at 360", () => {
  const phone: LabelMetrics = { fontPx: 13.5, iconPx: 36, maxWidth: 328 * 0.26, measure: (text) => text.length * 7.4 };
  const SNOWFALL: [string, number, number][] = [
    ["Snowmine", 0.3791, 0.7707],
    ["Snowtide", 0.474, 0.4448],
    ["Snowy Boardwalk", 0.5425, 0.717],
    ["Beach", 0.2447, 0.6578],
    ["Snowfield", 0.4805, 0.8629],
    ["Snowberry", 0.6983, 0.7427],
    ["Pinespring", 0.0512, 0.5498],
    ["Snowspring", 0.3831, 0.595],
    ["Countryside", 0.5779, 0.3228],
    ["Lobster", 0.6574, 0.4607],
    ["Little Pond", 0.6709, 0.595],
    ["Islet of Paths", 0.9208, 0.6548],
  ];
  const spots = SNOWFALL.map(([name, x, y]) => spot(name, x, y));
  const MARGIN = 4;

  function check(width: number, height: number, station: { x: number; y: number }) {
    const block = squareAround({ x: station.x * width, y: station.y * height }, 32);
    const placed = placeLabels(spots, width, height, phone, [block]);
    for (const item of placed) {
      const label = item.label;
      expect(label.left, `${item.id} left`).toBeGreaterThanOrEqual(MARGIN);
      expect(label.right, `${item.id} right`).toBeLessThanOrEqual(width - MARGIN);
      expect(label.top, `${item.id} top`).toBeGreaterThanOrEqual(MARGIN);
      expect(overlapArea(label, block), `${item.id} over the station`).toBe(0);
      expect(overlapArea(label, squareAround(item.center, phone.iconPx)), `${item.id} over its icon`).toBe(0);
    }
    return placed;
  }

  it("keeps a label at the left edge fully inside the map", () => {
    const placed = check(328, 420, { x: 0.5, y: 0.2 });
    const pinespring = placed.find((item) => item.id === "Pinespring");
    expect(pinespring?.label.left).toBeGreaterThanOrEqual(MARGIN);
  });

  it("keeps every label off the station anchor wherever it sits near an islet", () => {
    for (const [, x, y] of SNOWFALL) check(328, 420, { x, y: Math.min(0.95, y + 0.07) });
  });

  it("holds at the phone widths in between and is deterministic", () => {
    for (const width of [320, 328, 344, 360]) {
      const one = check(width, 420, { x: 0.7, y: 0.8 });
      const two = check(width, 420, { x: 0.7, y: 0.8 });
      expect(one.map((item) => item.side)).toEqual(two.map((item) => item.side));
    }
  });
});

