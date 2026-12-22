import { describe, expect, it } from "vitest";
import { parseBanners } from "./banners";
import type { DataTable } from "./data-tables";
import {
  EMPTY_LOG,
  GUARANTEE_CALLS,
  MAX_UNDO,
  NO_COSTS,
  addCalls,
  averagePayout,
  buildCosts,
  buildPools,
  clearCalls,
  collectionSummary,
  parseTracker,
  payoutPlan,
  poolBanner,
  setSince,
  toggleKey,
  undoCalls,
  untilGuarantee,
} from "./starsea-call";

const item = (eng: string, ref?: string, qty?: number) => [
  { name: { eng }, ...(ref ? { ref } : {}), ...(qty ? { qty } : {}) },
];

const POOLS: DataTable = {
  title: { eng: "Pools" },
  sections: [
    {
      id: "pool-1",
      title: { eng: "Night Parade", deu: "Nachtparade" },
      columns: [
        { key: "item", type: "items", label: { eng: "Item" } },
        { key: "duplicate", type: "number", label: { eng: "Duplicate" } },
      ],
      rows: [
        { qty: 1, item: item("Parade Dress", "clothing.1"), quality: { eng: "Miracle" }, duplicate: 20 },
        { qty: 1, item: item("Parade Net"), quality: { eng: "Rare" }, duplicate: 4 },
        { qty: 1, item: item("Parade Pin", "clothing.3"), quality: { eng: "Rare" }, duplicate: 4 },
      ],
    },
    {
      id: "pool-2",
      title: { eng: "Soft Rain" },
      columns: [
        { key: "item", type: "items", label: { eng: "Draw result" } },
        { key: "chance", type: "number", label: { eng: "Chance (%)" } },
      ],
      rows: [
        { qty: 100, item: item("Yarn", undefined, 100), chance: 2 },
        { qty: 20, item: item("Yarn", undefined, 20), chance: 8 },
        { qty: 5, item: item("Yarn", undefined, 5), chance: 90 },
      ],
    },
    {
      id: "pool-3",
      title: { eng: "Quiet Pool" },
      columns: [{ key: "item", type: "items", label: { eng: "Draw result" } }],
      rows: [{ qty: 5, item: item("Block", undefined, 5) }],
    },
    {
      id: "exchange-1",
      title: { eng: "Night Parade exchange" },
      columns: [],
      rows: [
        { item: item("Parade Dress", "clothing.1"), price: 220, currency: item("Curio Cloth") },
        { item: item("Parade Net"), price: 20, currency: item("Curio Cloth") },
        { item: item("Spellbubble"), price: 15, currency: item("Curio Cloth") },
      ],
    },
    {
      id: "exchange-2",
      title: { eng: "Soft Rain exchange" },
      columns: [],
      rows: [
        { item: item("Rain Top", "clothing.7"), price: 200, quality: { eng: "Stellar" }, currency: item("Yarn") },
        { item: item("Rain Doll", "clothing.8"), price: 70, quality: { eng: "Rare" }, currency: item("Yarn") },
      ],
    },
  ],
};

const CURRENCIES: DataTable = {
  title: { eng: "Currencies" },
  sections: [
    {
      id: "list",
      title: { eng: "Currencies" },
      columns: [],
      rows: [
        { name: item("Lucasprout") },
        { name: [{ name: { eng: "Sea Whistle", deu: "Seepfeife" } }] },
        { name: item("Curio Sea Whistle") },
      ],
    },
    {
      id: "exchange",
      title: { eng: "Exchange rates" },
      columns: [],
      rows: [
        { from: item("Curio Sea Whistle"), to: item("Lucasprout"), rate: 80 },
        { from: item("Curio Sea Whistle"), to: item("Starberry"), rate: 81 },
        { from: item("Sea Whistle"), to: item("Lucasprout"), rate: 60 },
      ],
    },
  ],
};

const [direct, payout, quiet] = buildPools(POOLS, "eng");

describe("Starsea Call pools", () => {
  it("tells direct pools from pay-out pools by their columns", () => {
    expect([direct.kind, payout.kind]).toEqual(["direct", "payout"]);
    expect([direct.whistle, payout.whistle]).toEqual(["curio", "sea"]);
    expect([direct.guarantee, payout.guarantee]).toEqual(["outfit", "payout"]);
    expect([direct.currency, payout.currency, quiet.currency]).toEqual(["Curio Cloth", "Yarn", "Block"]);
    expect(buildPools(POOLS, "deu")[0].name).toBe("Nachtparade");
    expect(buildPools(null, "eng")).toEqual([]);
  });

  it("joins exchange prices to the pieces a direct pool gives", () => {
    expect(direct.pieces.map((piece) => [piece.key, piece.duplicate, piece.price])).toEqual([
      ["clothing.1", 20, 220],
      ["name:Parade Net", 4, 20],
      ["clothing.3", 4, undefined],
    ]);
  });

  it("averages a call's pay-out over the chance column", () => {
    expect(payout.averagePayout).toBeCloseTo(8.1, 6);
    expect(averagePayout([{ amount: 10, chance: 49.9 }, { amount: 20, chance: 49.9 }])).toBeCloseTo(15, 6);
    expect(quiet.averagePayout).toBeNull();
  });

  it("estimates the calls still needed for the picked pieces", () => {
    expect(payoutPlan(payout, 27, ["clothing.7", "clothing.8", "gone"])).toEqual({
      picked: 2,
      cost: 270,
      need: 243,
      calls: 30,
    });
    expect(payoutPlan(payout, 500, ["clothing.7"]).calls).toBe(0);
    expect(payoutPlan(quiet, 0, []).calls).toBeNull();
  });

  it("lists what is missing from a direct pool and what it costs", () => {
    const summary = collectionSummary(direct, ["clothing.1"]);
    expect(summary.owned).toBe(1);
    expect(summary.missing.map((piece) => piece.name)).toEqual(["Parade Net", "Parade Pin"]);
    expect([summary.cost, summary.unpriced]).toEqual([20, 1]);
  });

  it("reads whistle prices from the currency table", () => {
    expect(buildCosts(CURRENCIES, "deu")).toEqual({
      sprout: "Lucasprout",
      curio: { name: "Curio Sea Whistle", sprouts: 80 },
      sea: { name: "Seepfeife", sprouts: 60 },
    });
    expect(buildCosts(null, "eng")).toEqual(NO_COSTS);
  });

  it("finds the banner that names the pool", () => {
    const banners = parseBanners(`| Pool | What | Ends |
|---|---|---|
| Soft Rain and Night Parade | Two sets | 2027-01-05 05:59 server time |
| Other | Furniture | 2027-02-24 05:29 UTC+8 |`);
    expect(poolBanner(direct, banners)?.date).toBe("2027-01-05");
    expect(poolBanner(payout, banners)?.name).toBe("Soft Rain and Night Parade");
    expect(poolBanner(quiet, banners)).toBeUndefined();
  });
});

describe("Starsea Call confirmed rates", () => {
  const confirmed: DataTable = {
    ...POOLS,
    sections: POOLS.sections.map((section) =>
      section.id === "pool-2"
        ? {
            ...section,
            outcomes: [
              { amount: 100, dropRate: 2, rateStatus: "confirmed" },
              { amount: 24, dropRate: 2.6667, rateStatus: "confirmed" },
              { amount: 22, dropRate: 2.6667, rateStatus: "confirmed" },
              { amount: 20, dropRate: 2.6667, rateStatus: "confirmed" },
              { amount: 8, dropRate: 22.5, rateStatus: "confirmed" },
              { amount: 7, dropRate: 22.5, rateStatus: "confirmed" },
              { amount: 6, dropRate: 22.5, rateStatus: "confirmed" },
              { amount: 5, dropRate: 22.5, rateStatus: "confirmed" },
            ],
          }
        : section,
    ),
  };

  it("averages over the confirmed drop rates when the pool has them", () => {
    const [, soft] = buildPools(confirmed, "eng");
    expect(soft.averagePayout).toBeCloseTo(9.61, 4);
    expect(soft.outcomes).toHaveLength(8);
  });
});

describe("Starsea Call log", () => {
  it("counts calls and restarts the guarantee counter on the tenth", () => {
    let log = addCalls(EMPTY_LOG, 1);
    expect([log.calls, log.since, untilGuarantee(log.since)]).toEqual([1, 1, 9]);
    for (let call = 0; call < 8; call += 1) log = addCalls(log, 1);
    expect([log.calls, log.since]).toEqual([9, 9]);
    log = addCalls(log, 1);
    expect([log.calls, log.since, untilGuarantee(log.since)]).toEqual([10, 0, GUARANTEE_CALLS]);
    log = addCalls(setSince(log, 3), 10);
    expect([log.calls, log.since]).toEqual([20, 3]);
  });

  it("undoes one step at a time and keeps a bounded history", () => {
    let log = addCalls(addCalls(EMPTY_LOG, 10), 1);
    log = setSince(log, 0);
    expect([log.calls, log.since]).toEqual([11, 0]);
    log = undoCalls(log);
    expect([log.calls, log.since]).toEqual([11, 1]);
    log = undoCalls(undoCalls(log));
    expect(log.calls).toBe(0);
    expect(undoCalls(log)).toBe(log);
    const cleared = clearCalls(addCalls(EMPTY_LOG, 7));
    expect(undoCalls(cleared).calls).toBe(7);
    let long = EMPTY_LOG;
    for (let call = 0; call < MAX_UNDO + 5; call += 1) long = addCalls(long, 1);
    expect(long.past.length).toBe(MAX_UNDO);
  });

  it("keeps picks and owned pieces through call changes", () => {
    const log = addCalls({ ...EMPTY_LOG, want: ["a"], owned: ["b"] }, 10);
    expect([log.want, log.owned]).toEqual([["a"], ["b"]]);
    expect(toggleKey(["a"], "a")).toEqual([]);
    expect(toggleKey(["a"], "b")).toEqual(["a", "b"]);
  });

  it("reads stored state defensively", () => {
    expect(parseTracker("not json")).toEqual({ pools: {}, held: {} });
    expect(parseTracker("[]")).toEqual({ pools: {}, held: {} });
    expect(
      parseTracker(
        '{"pools":{"1":{"calls":12.7,"since":40,"past":[[1,2],"x",[3]],"want":["a",5,"a"],"owned":"no"},"2":7},"held":{"Yarn":-4,"Block":31,"Cloth":"x"}}',
      ),
    ).toEqual({
      pools: {
        "1": { calls: 12, since: 9, past: [[1, 2]], want: ["a"], owned: [] },
        "2": EMPTY_LOG,
      },
      held: { Yarn: 0, Block: 31, Cloth: 0 },
    });
  });
});
