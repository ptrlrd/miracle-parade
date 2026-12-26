import { describe, expect, it } from "vitest";
import type { DataMention, DataTable } from "@/lib/data-tables";
import { dyeCost, flowerDye } from "@/lib/flower-dye";

const mention = (id: string, rows: DataMention["rows"]): DataMention => ({
  key: "hair-dye",
  title: {},
  section: { id, title: {}, columns: [] },
  rows,
});
const pair = (flowerA: string, flowerB: string, dye: string) => ({ flowerA: { eng: flowerA }, flowerB: { eng: flowerB }, dye: { eng: dye } });
const purple = mention("flowers", [{ tier: { eng: "Common" }, countsAs: { eng: "Purple" } }]);

describe("what a flower dyes", () => {
  it("names the other flower's color, whichever side it is on", () => {
    const dye = flowerDye([purple, mention("combinations", [pair("Pink", "Purple", "Red"), pair("Purple", "Teal", "Blue")])], "eng");
    expect(dye?.results.map(({ partner, dye }) => [partner.name, dye.name])).toEqual([["Pink", "Red"], ["Teal", "Blue"]]);
    expect(dye?.tier.name).toBe("Common");
  });

  it("is empty without any combination", () => {
    expect(flowerDye([purple], "eng")).toBeNull();
  });

  it("reads the amounts from the rule", () => {
    const table = {
      title: {},
      sections: [{ id: "rules", title: {}, columns: [], rows: [{ fact: { eng: "Run by" }, value: { eng: "Nimue" } }, { value: { eng: "one dye takes 30 Common, 3 Uncommon, 2 Rare or 1 Stellar flowers of a matching color" } }] }],
    } as DataTable;
    expect(dyeCost(table)).toEqual({ common: "30", uncommon: "3", rare: "2", stellar: "1" });
    expect(dyeCost({ title: {}, sections: [] })).toBeNull();
  });
});
