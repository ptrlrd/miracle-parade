import { describe, expect, it } from "vitest";
import { mergeSlots } from "@/lib/dish-slots";
import type { DishSlot } from "@/types/game-data";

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
