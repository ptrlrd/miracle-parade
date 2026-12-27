import { describe, expect, it } from "vitest";
import { oreLead } from "@/lib/ore-lead";
import type { WhereSource } from "@/lib/where";

const mined = (name: string, chance: number | null, method: WhereSource["method"] = "mine"): WhereSource => ({
  ref: null,
  name: { eng: name },
  chance,
  times: 5,
  method,
  places: [],
  planets: [],
  status: "unknown",
});

describe("what to break for an ore", () => {
  it("names every deposit that always drops it and the best of the rest", () => {
    const lead = oreLead({
      droppedBy: [mined("Iron Deposit", 1), mined("Goldflux Quartz Deposit", 100), mined("Goldflux Iron Deposit", 100), mined("Chalcocite Deposit", 0.3)],
    });
    expect(lead).toEqual({
      deposits: [{ eng: "Goldflux Quartz Deposit" }, { eng: "Goldflux Iron Deposit" }],
      chance: 100,
      everyHit: true,
      otherBest: 1,
    });
  });

  it("joins the two kinds of Stone Deposit under one name with the better chance", () => {
    expect(oreLead({ droppedBy: [mined("Stone Deposit (×5)", 24), mined("Stone Deposit (×1)", 25)] })).toMatchObject({
      deposits: [{ eng: "Stone Deposit" }],
      chance: 25,
    });
  });

  it("names one deposit and claims nothing about others when no deposit is certain", () => {
    expect(oreLead({ droppedBy: [mined("Iron Deposit", 75), mined("Chalcocite Deposit", 91.5)] })).toEqual({
      deposits: [{ eng: "Chalcocite Deposit" }],
      chance: 91.5,
      everyHit: false,
      otherBest: null,
    });
  });

  it("has nothing to say without a mined deposit of known chance", () => {
    expect(oreLead({ droppedBy: [mined("Iron Deposit", null), mined("Oak", 50, "chop")] })).toBeNull();
    expect(oreLead(null)).toBeNull();
  });
});
