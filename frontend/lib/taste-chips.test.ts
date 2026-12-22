import { describe, expect, it } from "vitest";
import type { Clothing, Furniture } from "@/types/game-data";
import { hasItemList, tasteLists, type TagPool } from "./taste-chips";

const piece = (extra: object) => extra as unknown as Furniture & Clothing;

const pool: TagPool = {
  furniture: [
    piece({ colors: { value: ["color:white", "color:red"] }, slot: { value: "furniture:lamp" } }),
    piece({ colors: { value: ["color:white"] } }),
    piece({ colors: { value: ["color:black"] } }),
  ],
  clothing: [
    piece({ colors: { value: ["color:white"] }, styles: { value: ["style:cozy"] }, slot: { value: "clothing:top" } }),
  ],
};

describe("tasteLists", () => {
  it("counts both lists for a shared color tag", () => {
    expect(tasteLists("color:white", pool)).toEqual([
      { segment: "furniture", href: "/furniture?color=white", count: 2 },
      { segment: "clothing", href: "/clothing?color=white", count: 1 },
    ]);
  });

  it("drops a list with no matches", () => {
    expect(tasteLists("color:red", pool).map((list) => list.segment)).toEqual(["furniture"]);
  });

  it("sends a style tag to clothing only", () => {
    expect(tasteLists("style:cozy", pool)).toEqual([{ segment: "clothing", href: "/clothing?style=cozy", count: 1 }]);
  });

  it("has no lists for dish, creature and plant tags", () => {
    expect(hasItemList("dish:fruit")).toBe(false);
    expect(tasteLists("dish:fruit", pool)).toEqual([]);
  });

  it("has no counts without a pool", () => {
    expect(tasteLists("color:white", null)).toEqual([]);
  });
});
