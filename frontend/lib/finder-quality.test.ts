import { describe, expect, it } from "vitest";
import { CARP, COD, MEAT, RARE_BEET, RARE_CARP, STAR_CARP, TOMATO, WHEAT, buildFixtureFinder } from "./cook-list-fixtures";
import { gradeOfGroups, gradeOfName, gradeOfNeed, withoutGradeNote } from "./finder-grade";
import { gradeShortfall, gradeWarning } from "./finder-quality";

const finder = buildFixtureFinder();
const byName = (name: string) => finder.recipes.find((each) => each.name === name)!;
const info = new Map(finder.ingredients.map((item) => [item.key, item]));
const holding = (...keys: string[]) => Object.fromEntries(keys.map((key) => [key, 1]));

describe("grades", () => {
  it("reads the grade from groups, names and slots", () => {
    expect(gradeOfGroups(["class:fish", "class:fish#2"])).toBe(2);
    expect(gradeOfGroups(["class:fish#2", "class:fish#3"])).toBe(3);
    expect(gradeOfGroups(["class:fish"])).toBeUndefined();
    expect(gradeOfName("Carrot (Rare)")).toBe(2);
    expect(gradeOfName("Carrot ( stellar )")).toBe(3);
    expect(gradeOfName("Carrot")).toBeUndefined();
    expect(gradeOfNeed(byName("Rare Fish Pie").needs[0])).toBe(2);
    expect(gradeOfNeed(byName("Fish Pie").needs[0])).toBeUndefined();
    expect(withoutGradeNote("Freshwater Fish (Rare)")).toBe("Freshwater Fish");
    expect(withoutGradeNote("Mariscos (Raro)")).toBe("Mariscos");
    expect(withoutGradeNote("(Rare)")).toBe("(Rare)");
  });

  it("marks rare and stellar ingredients and leaves normal ones plain", () => {
    expect(info.get(RARE_CARP.id)?.grade).toBe(2);
    expect(info.get(STAR_CARP.id)?.grade).toBe(3);
    expect(info.get(RARE_BEET.id)?.grade).toBe(2);
    expect(info.get(CARP.id)?.grade).toBeUndefined();
    expect(info.get("name:vegetable meat dish (stellar)")?.grade).toBe(3);
  });
});

describe("near miss reason", () => {
  const rareSlot = byName("Rare Fish Pie").needs[0];

  it("names the grade the slot needs and the item that is not that grade", () => {
    expect(gradeShortfall(rareSlot, holding(CARP.id), info)).toEqual({
      grade: 2,
      slots: ["Freshwater Fish"],
      held: "Carp",
    });
  });

  it("says nothing when the held item fits, is another kind, or the slot has no grade", () => {
    expect(gradeShortfall(rareSlot, holding(RARE_CARP.id), info)).toBeNull();
    expect(gradeShortfall(rareSlot, holding(COD.id, WHEAT.id), info)).toBeNull();
    expect(gradeShortfall(rareSlot, {}, info)).toBeNull();
    expect(gradeShortfall(byName("Fish Pie").needs[0], holding(CARP.id), info)).toBeNull();
  });
});

describe("higher quality warning", () => {
  it("warns when the only held item for a plain slot is of a higher grade", () => {
    expect(gradeWarning(byName("Fish Pie"), holding(RARE_CARP.id, WHEAT.id), info)).toEqual({
      grade: 2,
      slots: ["Freshwater Fish"],
      held: "Koi",
    });
  });

  it("does not warn when a plain item could fill the slot instead", () => {
    expect(gradeWarning(byName("Fish Pie"), holding(RARE_CARP.id, CARP.id, WHEAT.id), info)).toBeNull();
  });

  it("does not warn for matching grades, exact items or empty hands", () => {
    expect(gradeWarning(byName("Rare Fish Pie"), holding(RARE_CARP.id, WHEAT.id), info)).toBeNull();
    expect(gradeWarning(byName("Fish Pie"), holding(CARP.id, WHEAT.id), info)).toBeNull();
    expect(gradeWarning(byName("Milk Toast"), holding(TOMATO.id, MEAT.id), info)).toBeNull();
    expect(gradeWarning(byName("Fish Pie"), {}, info)).toBeNull();
  });

  it("says nothing about a stellar item and a rare slot, which the current rule does not fill", () => {
    expect(gradeWarning(byName("Rare Fish Pie"), holding(STAR_CARP.id, WHEAT.id), info)).toBeNull();
  });
});
