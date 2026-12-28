import { describe, expect, it } from "vitest";
import { goesWith, sameType, type ClothingSketch } from "@/lib/clothing-index";
import type { ClothingCategory } from "@/types/game-data";

const piece = (id: string, no: number, category: ClothingCategory, colors: string[], styles: string[], more: Partial<ClothingSketch> = {}): ClothingSketch => ({
  id, no, category, type: null, colors, materials: [], styles, way: null, ...more,
});
const own = piece("dress", 1, "dress", ["pink", "black"], ["youthful"]);

describe("what goes well with a piece", () => {
  it("picks one piece per other slot that shares a color and a style, and never a top or bottom with a dress", () => {
    const wardrobe = [
      own,
      piece("top", 2, "top", ["pink"], ["youthful"]),
      piece("bottom", 3, "bottom", ["pink"], ["youthful"]),
      piece("shoes-late", 9, "shoes", ["pink"], ["youthful"]),
      piece("shoes-early", 4, "shoes", ["pink"], ["youthful"]),
      piece("hat-close", 8, "hat", ["pink", "black"], ["youthful"]),
      piece("hat", 5, "hat", ["pink"], ["youthful"]),
      piece("bag", 6, "bag", ["pink"], ["elegant"]),
      piece("socks", 7, "socks", ["green"], ["youthful"]),
    ];
    expect(goesWith(wardrobe, "dress").map((each) => each.id)).toEqual(["shoes-early", "hat-close"]);
    expect(goesWith(wardrobe, "top").map((each) => each.id)).not.toContain("dress");
  });

  it("never puts a dress and separates in the same suggestion", () => {
    const shoes = piece("shoes", 1, "shoes", ["pink"], ["youthful"]);
    const slots = goesWith([shoes, own, piece("top", 2, "top", ["pink"], ["youthful"]), piece("bottom", 3, "bottom", ["pink"], ["youthful"])], "shoes");
    expect(slots.map((each) => each.category)).toEqual(["top", "bottom"]);
  });

  it("shows nothing with fewer than two matches", () => {
    expect(goesWith([own, piece("shoes", 2, "shoes", ["pink"], ["youthful"])], "dress")).toEqual([]);
  });

  it("offers other hairstyles of the same length instead of an outfit", () => {
    const hair = (id: string, no: number, type: string) => piece(id, no, "hair", [], [], { type });
    const wardrobe = [hair("b", 3, "clothing:short-hair"), hair("own", 1, "clothing:short-hair"), hair("a", 2, "clothing:short-hair"), hair("long", 4, "clothing:long-hair")];
    expect(sameType(wardrobe, "own")?.others.map((each) => each.id)).toEqual(["a", "b"]);
    expect(goesWith(wardrobe, "own")).toEqual([]);
    expect(sameType(wardrobe, "long")).toBeNull();
  });
});
