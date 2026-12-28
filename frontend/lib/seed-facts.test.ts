import { describe, expect, it } from "vitest";
import type { DataMention } from "@/lib/data-tables";
import { namesFinishedLevel, seedGrowth, seedUnlockLevel } from "@/lib/seed-facts";
import type { Entity } from "@/types/game-data";

const row = (label: string, value: string) => ({ label: { eng: label }, value: { eng: value } });

describe("seed facts", () => {
  it("reads the Farming Skill level the game names", () => {
    expect(seedUnlockLevel({ extra: [row("Unlocked at", "Farming Skill Lv. 3")] })).toBe(3);
    expect(seedUnlockLevel({ extra: [row("Unlocked at", "Bond Level 5")] })).toBeNull();
    expect(seedUnlockLevel({})).toBeNull();
  });

  it("says which level the growing row finishes and which one that reaches", () => {
    const mention = (key: string): DataMention => ({
      key,
      title: {},
      section: { id: "levels", title: {}, columns: [{ key: "level", label: { eng: "Level" }, type: "number" }] },
      rows: [{ level: 2, goal: { eng: "Harvest 20 crops" } }],
    });
    const words = (finish: number, reach: number) => `finish ${finish}, reach ${reach}`;
    const farming = namesFinishedLevel(mention("farming"), words);
    expect(farming.rows[0].level).toBe("finish 2, reach 3");
    expect(farming.section.columns[0].type).toBe("text");
    expect(namesFinishedLevel(mention("cooking"), words)).toEqual(mention("cooking"));
  });

  it("tells how the regular plant grows, not the stunted one", () => {
    const plant = (grade: string) => ({ name: { eng: grade }, extra: [row("Grown from", "Tomato Seeds"), row("Grade", grade), row("Growth", `Seeds → ${grade} Plant`)] }) as unknown as Entity;
    expect(seedGrowth({ name: { eng: "Tomato Seeds" } }, [plant("Stunted"), plant("Regular")])?.value.eng).toBe("Seeds → Regular Plant");
    expect(seedGrowth({ name: { eng: "Rope" } }, [plant("Regular")])).toBeUndefined();
  });
});
