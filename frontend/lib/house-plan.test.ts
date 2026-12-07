import { describe, expect, it } from "vitest";
import {
  catalogOf,
  decodePlan,
  emptyRoom,
  encodePlan,
  estimateRating,
  freeSpot,
  levelOf,
  overlapping,
  resize,
  roomsFor,
  shopTotal,
  type PlannerPiece,
  type Room,
} from "./house-plan";

const BED: PlannerPiece = { id: "10", name: "Bed", slug: "bed", category: "basic", w: 2, h: 3, price: 500 };
const STOOL: PlannerPiece = { id: "11", name: "Stool", slug: "stool", category: "basic", w: 1, h: 1 };
const catalog = catalogOf([BED, STOOL]);

describe("planning a house", () => {
  it("starts each house level with its rooms", () => {
    expect(roomsFor(1)).toEqual([{ w: 6, h: 6, items: [] }]);
    expect(roomsFor(5)).toHaveLength(3);
    expect(levelOf(roomsFor(3))).toBe(3);
    expect(levelOf([emptyRoom(7, 9)])).toBeNull();
    expect(levelOf([emptyRoom(7, 9), emptyRoom(12, 5)])).toBe(4);
  });

  it("places a new piece on the first free tiles and turns it when that is the only way", () => {
    const room: Room = { w: 4, h: 4, items: [{ id: "10", x: 0, y: 0, turn: 0 }] };
    expect(freeSpot(room, catalog, STOOL)).toEqual({ id: "11", x: 2, y: 0, turn: 0 });
    expect(freeSpot(room, catalog, BED)).toEqual({ id: "10", x: 2, y: 0, turn: 0 });
    const narrow: Room = { w: 4, h: 4, items: [{ id: "10", x: 0, y: 0, turn: 1 }, { id: "10", x: 0, y: 2, turn: 1 }] };
    expect(freeSpot(narrow, catalog, STOOL)).toEqual({ id: "11", x: 3, y: 0, turn: 0 });
  });

  it("marks pieces that share a tile", () => {
    const room: Room = {
      w: 6,
      h: 6,
      items: [
        { id: "10", x: 0, y: 0, turn: 0 },
        { id: "11", x: 1, y: 2, turn: 0 },
        { id: "11", x: 5, y: 5, turn: 0 },
      ],
    };
    expect([...overlapping(room, catalog)]).toEqual([0, 1]);
  });

  it("keeps pieces inside a room that shrinks", () => {
    const room: Room = { w: 10, h: 10, items: [{ id: "10", x: 8, y: 7, turn: 0 }] };
    expect(resize(room, 6, 6, catalog)).toEqual({ w: 6, h: 6, items: [{ id: "10", x: 4, y: 3, turn: 0 }] });
    expect(resize(room, 99, 1, catalog)).toMatchObject({ w: 16, h: 4 });
  });

  it("round-trips a plan through its link and drops what it does not know", () => {
    const rooms: Room[] = [
      { w: 8, h: 8, items: [{ id: "10", x: 1, y: 2, turn: 1 }, { id: "11", x: 7, y: 7, turn: 0 }] },
      { w: 10, h: 6, items: [] },
    ];
    const text = encodePlan(rooms);
    expect(text).toBe("8x8-10.1.2.1-11.7.7_10x6");
    expect(decodePlan(text, catalog)).toEqual(rooms);
    expect(decodePlan("8x8-999.0.0-11.40.40", catalog)).toEqual([{ w: 8, h: 8, items: [{ id: "11", x: 7, y: 7, turn: 0 }] }]);
    expect(decodePlan("nonsense", catalog)).toBeNull();
    expect(decodePlan("", catalog)).toBeNull();
  });

  it("keeps the chosen floor and walls in the link and only accepts real coverings", () => {
    const covered = catalogOf([
      BED,
      { id: "20", name: "Teak", slug: "teak", category: "fixtures", w: 1, h: 1, surface: "floor" },
      { id: "21", name: "Stripes", slug: "stripes", category: "fixtures", w: 1, h: 1, surface: "wall" },
    ]);
    const rooms: Room[] = [{ w: 6, h: 6, floor: "20", wall: "21", items: [{ id: "10", x: 0, y: 0, turn: 3 }] }];
    expect(encodePlan(rooms)).toBe("6x6-f20-w21-10.0.0.3");
    expect(decodePlan("6x6-f20-w21-10.0.0.3", covered)).toEqual(rooms);
    expect(decodePlan("6x6-f21-w10-20.1.1", covered)).toEqual([{ w: 6, h: 6, items: [] }]);
  });

  it("estimates the Home Rating from count, sets, colors, rarity and repeats", () => {
    const chair: PlannerPiece = {
      id: "30", name: "Chair", slug: "chair", category: "decor", w: 1, h: 1,
      set: "Daisy", colors: ["white"], materials: ["wood"], rarity: 4,
    };
    const shelf = catalogOf([chair]);
    const many = (n: number): Room[] => [
      { w: 16, h: 16, items: Array.from({ length: n }, (_, i) => ({ id: "30", x: i, y: 0, turn: 0 as const })) },
    ];
    expect(estimateRating(many(0), shelf)).toBe(0);
    expect(estimateRating(many(3), shelf)).toBe(6 + 30 + 20);
    expect(estimateRating(many(4), shelf)).toBe(8 + 30 + 30 + 30 + 15 + 20);
    expect(estimateRating(many(8), shelf)).toBe(16 - 40 + 60 + 60 + 70 + 30 + 50);
  });

  it("adds up shop prices and counts pieces without one", () => {
    const rooms: Room[] = [{ w: 6, h: 6, items: [{ id: "10", x: 0, y: 0, turn: 0 }, { id: "11", x: 3, y: 3, turn: 0 }] }];
    expect(shopTotal(rooms, catalog)).toEqual({ total: 500, unpriced: 1 });
  });
});
