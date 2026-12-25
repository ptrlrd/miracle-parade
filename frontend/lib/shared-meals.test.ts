import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { comesForMeals } from "@/lib/shared-meals";

const MESSAGES = join(process.cwd(), "messages");

describe("shared meal pointer", () => {
  it("skips Neighbors whose meals are not confirmed and characters who never settle", () => {
    const nerina = "neighbor.1015";
    const frostia = "neighbor.1005";
    const mobai = "neighbor.1007";
    const mors = "neighbor.7";
    expect([nerina, frostia, mobai, mors].filter(comesForMeals)).toEqual([]);
  });

  it("does not take a longer id for a guest", () => {
    expect(comesForMeals("neighbor.11")).toBe(true);
    expect(comesForMeals("neighbor.110")).toBe(false);
    expect(comesForMeals("furniture.11")).toBe(false);
  });

  it("names the Neighbor and links the guide once in every language", () => {
    const files = readdirSync(MESSAGES).filter((file) => file.endsWith(".json"));
    expect(files).toHaveLength(15);
    for (const file of files) {
      const line: string = JSON.parse(readFileSync(join(MESSAGES, file), "utf8")).bondQuests.sharedMeal;
      expect(line.match(/\{name\}/g), file).toHaveLength(1);
      expect(line.match(/<link>[^<]+<\/link>/g), file).toHaveLength(1);
    }
  });
});
