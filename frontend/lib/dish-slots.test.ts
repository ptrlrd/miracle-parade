import { describe, expect, it } from "vitest";
import { dishFills, mergeSlots } from "@/lib/dish-slots";
import type { DishPick, DishPriceRange, DishSlot } from "@/types/game-data";

function slot(label: string, qty = 1, grade: DishSlot["grade"] = null): DishSlot {
  return {
    label: { eng: label, jpn: `${label}-jp` },
    grade,
    qty,
    options: [
      { name: { eng: label.replace(/ ×\d+$/, "") }, classKey: null, expandable: false, partial: false, count: 0, fits: [] },
    ],
  };
}

const pick = (slug: string, qty = 1): DishPick => ({
  entry: { kind: "crop", id: `crop.${slug}`, slug, name: { eng: slug } },
  qty,
});

describe("dishFills", () => {
  const range: DishPriceRange = {
    min: 24,
    max: 100,
    complete: true,
    cheapest: [pick("pepper"), pick("pepper")],
    dearest: [pick("plump-tomato"), pick("rice", 2)],
  };

  it("counts an ingredient that fills two slots once, with its amount", () => {
    expect(dishFills(range).map(({ end, price, picks }) => [end, price, picks.map((each) => [each.entry.slug, each.qty])])).toEqual([
      ["cheapest", 24, [["pepper", 2]]],
      ["dearest", 100, [["plump-tomato", 1], ["rice", 2]]],
    ]);
  });

  it("says nothing when the range is incomplete, both ends match, or no ingredient is named", () => {
    expect(dishFills({ ...range, complete: false })).toEqual([]);
    expect(dishFills({ ...range, max: 24 })).toEqual([]);
    expect(dishFills({ min: 24, max: 100, complete: true })).toEqual([]);
    expect(dishFills(undefined)).toEqual([]);
  });
});

describe("mergeSlots", () => {
  it("joins repeated slots into one with the total quantity", () => {
    const merged = mergeSlots([slot("Vegetables"), slot("Fish"), slot("Vegetables")]);
    expect(merged.map((each) => each.qty)).toEqual([2, 1]);
    expect(merged[0].label).toEqual({ eng: "Vegetables ×2", jpn: "Vegetables-jp ×2" });
  });

  it("adds quantities that were already counted", () => {
    const merged = mergeSlots([slot("Fruit ×2", 2), slot("Fruit")]);
    expect(merged).toHaveLength(1);
    expect(merged[0].qty).toBe(3);
    expect(merged[0].label.eng).toBe("Fruit ×3");
  });

  it("keeps different grades apart and leaves single slots alone", () => {
    const rare = slot("Corn", 1, "rare");
    const plain = slot("Corn");
    expect(mergeSlots([rare, plain])).toEqual([rare, plain]);
  });
});
