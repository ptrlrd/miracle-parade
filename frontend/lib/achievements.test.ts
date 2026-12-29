import { describe, expect, it } from "vitest";
import type { DataSection } from "./data-tables";
import { achievementAnchor, achievementPage, goalEntityName, groupAchievements } from "./achievements";

const row = (name: string, goal: string, tier: number, count: number, points: number) => ({
  name: { eng: name, deu: `${name}-de` },
  goal: { eng: goal },
  tier,
  count,
  points,
});

const SECTION: DataSection = {
  id: "g100",
  title: { eng: "Creatures" },
  columns: [],
  rows: [
    row("Angler", "Catch fish on your planet", 2, 100, 300),
    row("Angler", "Catch fish on your planet", 1, 25, 200),
    row("Caught a Snakehead", "Catch a Redmoon Snakehead", 1, 1, 100),
    { goal: { eng: "No name" }, tier: 1 },
  ],
};

describe("achievements", () => {
  it("joins the tiers of one achievement in tier order and adds up the points", () => {
    const grouped = groupAchievements(SECTION, "eng");
    expect(grouped).toHaveLength(2);
    expect(grouped[0].tiers).toEqual([
      { tier: 1, count: 25, points: 200 },
      { tier: 2, count: 100, points: 300 },
    ]);
    expect(grouped[0].points).toBe(500);
  });

  it("uses the reader's language for names and goals", () => {
    expect(groupAchievements(SECTION, "deu")[0].name).toBe("Angler-de");
  });

  it("names the creature or outfit a goal is about", () => {
    expect(goalEntityName("Catch a Redmoon Snakehead")).toBe("Redmoon Snakehead");
    expect(goalEntityName("Catch an Aurora Swallowtail on your planet")).toBe("Aurora Swallowtail");
    expect(goalEntityName("Put on a Sylvan Dream Dinosaur Onesie")).toBe("Sylvan Dream Dinosaur Onesie");
    expect(goalEntityName("Chop wood on your planet")).toBeNull();
  });

  it("points a goal at the page it is about", () => {
    expect(achievementPage("Spend more Dough at Glenn's Goods")).toBe("/shops/glenns-goods");
    expect(achievementPage("Encounter Neighbors in the Starsea")).toBe("/neighbors");
    expect(achievementPage("Become Best Friends with others")).toBe("/guides/best-friends");
    expect(achievementPage("Use Strength")).toBeNull();
  });

  it("gives every achievement an address made from its English name", () => {
    expect(groupAchievements(SECTION, "deu").map(({ english }) => achievementAnchor(english))).toEqual([
      "angler",
      "caught-a-snakehead",
    ]);
    expect(achievementAnchor("Cozy Homes for All!")).toBe("cozy-homes-for-all");
  });
});
