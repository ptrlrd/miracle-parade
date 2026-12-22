import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { DataTable } from "./data-tables";
import { buildPools } from "./starsea-call";
import {
  baseRateChance,
  chanceWithGuarantee,
  duplicateYield,
  expectedYield,
  expectedYieldOf,
  formatRate,
  parseOutcomes,
  parseRules,
} from "./starsea-odds";

interface SeedRow {
  name?: string;
  quality?: string;
  ref?: string | null;
  amount?: number;
  dropRate: number;
  duplicateValue?: number;
  rateStatus: string;
  rateBasis?: string;
}

interface SeedPool {
  ratesSource: string;
  rules: {
    tiers: {
      key: string;
      qualities?: string[];
      amounts?: number[];
      baseRate: number;
    }[];
    status: string;
    basis?: string;
    duplicateCurrency?: { name: string; expires: boolean };
    specificPiece?: { overallRate: number; individualGuarantee: boolean };
  };
  rows?: SeedRow[];
  outcomes?: SeedRow[];
}

const seed = JSON.parse(
  readFileSync(
    resolve(__dirname, "../../backend/seed/starsea-call-odds.json"),
    "utf8",
  ),
) as { pools: Record<string, SeedPool> };

const total = (rows: { dropRate: number }[]) =>
  rows.reduce((sum, row) => sum + row.dropRate, 0);

describe("Starsea Call odds data", () => {
  it("makes every pool's drop rates add up to 100 percent", () => {
    for (const [id, pool] of Object.entries(seed.pools)) {
      expect(
        Math.abs(total(pool.rows ?? pool.outcomes ?? []) - 100),
        id,
      ).toBeLessThan(0.01);
    }
  });

  it("makes each tier's pieces add up to the tier's base rate", () => {
    for (const id of ["pool-10001", "pool-10002", "pool-10003"]) {
      const pool = seed.pools[id];
      for (const tier of pool.rules.tiers) {
        const members = (pool.rows ?? []).filter((row) =>
          tier.qualities?.includes(row.quality ?? ""),
        );
        expect(members.length, `${id} ${tier.key}`).toBeGreaterThan(0);
        expect(total(members), `${id} ${tier.key}`).toBeCloseTo(
          tier.baseRate,
          3,
        );
      }
    }
  });

  it("sums the Cloud Waltz amounts to the stated tier rates", () => {
    const pool = seed.pools["pool-10004"];
    for (const tier of pool.rules.tiers) {
      const members = (pool.outcomes ?? []).filter((row) =>
        tier.amounts?.includes(row.amount ?? -1),
      );
      expect(members.length).toBe(tier.amounts?.length);
      expect(total(members)).toBeCloseTo(tier.baseRate, 3);
    }
  });

  it("matches duplicate values to the Rules lists", () => {
    const dream = (id: string) =>
      Object.fromEntries(
        (seed.pools[id].rows ?? []).map((row) => [
          row.name,
          row.duplicateValue,
        ]),
      );
    const galactic = dream("pool-10001");
    expect(galactic["Galactic Dreamseeker's Dress"]).toBe(20);
    expect(galactic["Dreamseeker's Star Cluster Tresses"]).toBe(20);
    for (const name of [
      "Dreamseeker's Staff",
      "Galactic Dreamseeker's Cape",
      "Dreamspark Eyes",
      "Galactic Dreamseeker's Frilled Beret",
    ]) {
      expect(galactic[name]).toBe(15);
    }
    for (const name of ["Boots", "Socks", "Gloves", "Earring"]) {
      expect(galactic[`Galactic Dreamseeker's ${name}`]).toBe(10);
    }
    for (const name of [
      "Starry Twin Bows",
      "Stardust Glasses",
      "Stardust Loafers",
      "Starry Night Insect Net",
    ]) {
      expect(galactic[name]).toBe(4);
    }
    for (const name of [
      "Star Paint",
      "Aqua Star Earrings",
      "Stardust Long Socks",
      "Aqua Star Face Paint",
    ]) {
      expect(galactic[name]).toBe(1);
    }
    const counts = (id: string) => {
      const out: Record<number, number> = {};
      for (const row of seed.pools[id].rows ?? [])
        out[row.duplicateValue ?? 0] = (out[row.duplicateValue ?? 0] ?? 0) + 1;
      return out;
    };
    expect(counts("pool-10002")).toEqual(counts("pool-10001"));
    expect(counts("pool-10003")).toEqual({ 20: 4, 10: 8, 2: 12 });
  });

  it("gives Astral Dreamseeker the same rates by tier, marked derived, with its own piece names", () => {
    const galactic = seed.pools["pool-10001"].rows ?? [];
    const astral = seed.pools["pool-10002"].rows ?? [];
    const sorted = (rows: SeedRow[]) =>
      rows.map((row) => row.dropRate).sort((a, b) => a - b);
    expect(sorted(astral)).toEqual(sorted(galactic));
    expect(
      astral.every((row) => row.rateStatus === "derived" && row.rateBasis),
    ).toBe(true);
    const names = new Set(galactic.map((row) => row.name));
    expect(astral.some((row) => names.has(row.name))).toBe(false);
    expect(seed.pools["pool-10002"].rules.status).toBe("derived");
    expect(seed.pools["pool-10002"].rules.specificPiece).toMatchObject({
      overallRate: 0.407,
      individualGuarantee: false,
    });
  });

  it("marks only the inferred Floradise rows as derived", () => {
    const rows = seed.pools["pool-10003"].rows ?? [];
    const derived = rows
      .filter((row) => row.rateStatus === "derived")
      .map((row) => row.name);
    expect(derived).toHaveLength(8);
    expect(rows.filter((row) => row.rateStatus === "confirmed")).toHaveLength(
      16,
    );
    expect(
      rows
        .filter((row) => row.rateStatus === "derived")
        .every((row) => row.dropRate === 7.75),
    ).toBe(true);
  });

  it("points every row at a site entry except the two pieces the site does not have yet", () => {
    const refless: string[] = [];
    for (const pool of Object.values(seed.pools)) {
      for (const row of pool.rows ?? []) {
        if (!row.ref) refless.push(row.name ?? "");
        else expect(row.ref).toMatch(/^(clothing|furniture)\.\d+$/);
      }
    }
    expect(refless.sort()).toEqual([
      "Starry Night Insect Net",
      "Starry Night Shovel",
    ]);
  });

  it("states the rules each tab lists", () => {
    const galactic = seed.pools["pool-10001"].rules;
    expect(galactic.tiers.map((tier) => tier.baseRate)).toEqual([7, 93]);
    expect(galactic.duplicateCurrency).toEqual({
      name: "Curio Cloth",
      expires: false,
    });
    const floradise = seed.pools["pool-10003"].rules;
    expect(floradise.tiers.slice(0, 2).map((tier) => tier.baseRate)).toEqual([
      1.4, 5.6,
    ]);
    expect(floradise.duplicateCurrency?.name).toBe("Curio Block");
    expect(seed.pools["pool-10004"].ratesSource).toBe(
      "In-game Curio List and Rules screens, checked 2026-12-21",
    );
  });
});

describe("Starsea Call odds helpers", () => {
  const pieces = [
    { key: "a", duplicateValue: 20 },
    { key: "b", duplicateValue: 15 },
    { key: "c" },
  ];

  it("adds up the duplicate currency for the copies held", () => {
    expect(duplicateYield(pieces, { a: 2, b: 3, c: 9, gone: 4 })).toBe(
      2 * 20 + 3 * 15,
    );
    expect(duplicateYield(pieces, { a: 0, b: -1, c: 5 })).toBe(0);
    expect(duplicateYield(pieces, { a: 1.9 })).toBe(20);
  });

  it("computes the chance of a particular piece from the base rate alone", () => {
    expect(baseRateChance(0.6825, 1)).toBeCloseTo(0.006825, 9);
    expect(baseRateChance(0.6825, 10)).toBeCloseTo(
      1 - Math.pow(1 - 0.006825, 10),
      9,
    );
    expect(baseRateChance(0, 50)).toBe(0);
    expect(baseRateChance(5, 0)).toBe(0);
    expect(baseRateChance(100, 3)).toBe(1);
  });

  it("is certain to get a set piece once the guarantee window is used", () => {
    expect(chanceWithGuarantee(7, 10, 1)).toBeCloseTo(0.07, 9);
    expect(chanceWithGuarantee(7, 10, 9)).toBeCloseTo(1 - Math.pow(0.93, 9), 9);
    expect(chanceWithGuarantee(7, 10, 10)).toBe(1);
    expect(chanceWithGuarantee(7, 10, 4, 6)).toBe(1);
    expect(chanceWithGuarantee(7, 10, 3, 6)).toBeCloseTo(
      1 - Math.pow(0.93, 3),
      9,
    );
  });

  it("works out the Cloud Waltz yarn per Production from the outcome table", () => {
    const outcomes = seed.pools["pool-10004"].outcomes as {
      amount: number;
      dropRate: number;
      rateStatus: "confirmed";
    }[];
    const hand =
      100 * 0.02 + (24 + 22 + 20) * 0.026667 + (8 + 7 + 6 + 5) * 0.225;
    expect(hand).toBeCloseTo(2 + 1.76002 + 5.85, 5);
    expect(expectedYield(outcomes)).toBeCloseTo(9.61, 2);
    expect(expectedYieldOf(outcomes, 10)).toBeCloseTo(96.1, 1);
    expect(expectedYield([])).toBeNull();
    expect(expectedYieldOf(outcomes, -1)).toBeNull();
  });

  it("formats a rate with four decimals", () => {
    expect(formatRate(0.6825)).toBe("0.6825%");
    expect(formatRate(7)).toBe("7.0000%");
  });

  it("reads rules and outcomes defensively", () => {
    expect(parseRules(null)).toBeNull();
    expect(parseRules({ tiers: [] })).toBeNull();
    expect(parseRules({ tiers: [{ key: "x", baseRate: 200 }] })).toBeNull();
    expect(
      parseRules({
        status: "confirmed",
        tiers: [{ key: "x", baseRate: 7, qualities: ["Miracle"] }],
      }),
    ).toEqual({
      status: "confirmed",
      tiers: [{ key: "x", baseRate: 7, qualities: ["Miracle"] }],
    });
    expect(parseOutcomes("no")).toEqual([]);
    expect(
      parseOutcomes([
        { amount: 5, dropRate: 22.5, rateStatus: "confirmed" },
        { amount: -1, dropRate: 1 },
      ]),
    ).toEqual([{ amount: 5, dropRate: 22.5, rateStatus: "confirmed" }]);
  });
});

describe("Starsea Call pools with odds", () => {
  const table: DataTable = {
    title: { eng: "Pools" },
    sections: [
      {
        id: "pool-1",
        title: { eng: "Night Parade" },
        columns: [
          { key: "duplicate", type: "number", label: { eng: "Duplicate" } },
        ],
        ratesSource: "In-game Curio List and Rules screens, checked 2026-12-21",
        rules: seed.pools["pool-10001"].rules,
        rows: [
          {
            qty: 1,
            item: [
              { name: { eng: "Dreamseeker's Staff" }, ref: "clothing.60595" },
            ],
            quality: { eng: "Stellar" },
            duplicate: 15,
            duplicateValue: 15,
            dropRate: 0.6825,
            rateStatus: "confirmed",
          },
          {
            qty: 1,
            item: [{ name: { eng: "Old Piece" } }],
            quality: { eng: "Rare" },
            duplicate: 4,
          },
        ],
      },
      {
        id: "pool-2",
        title: { eng: "Soft Rain" },
        columns: [],
        outcomes: seed.pools["pool-10004"].outcomes,
        rows: [
          {
            qty: 5,
            item: [{ name: { eng: "Yarn" }, qty: 5 }],
            chance: 90,
            dropRate: 90,
          },
        ],
      },
      {
        id: "pool-3",
        title: { eng: "Bare" },
        columns: [],
        rows: [{ qty: 5, item: [{ name: { eng: "Block" } }] }],
      },
    ],
  };
  const [direct, payout, bare] = buildPools(table, "eng");

  it("reads the odds into the pieces and the pool", () => {
    expect(direct.pieces[0]).toMatchObject({
      dropRate: 0.6825,
      duplicateValue: 15,
      duplicate: 15,
      rateStatus: "confirmed",
    });
    expect(
      `${formatRate(direct.pieces[0].dropRate ?? 0)} · duplicate gives ${direct.pieces[0].duplicateValue} ${direct.rules?.duplicateCurrency?.name}`,
    ).toBe("0.6825% · duplicate gives 15 Curio Cloth");
    expect(direct.rules?.guarantee).toEqual({
      window: 10,
      unit: "call",
      tiers: ["set"],
    });
    expect(direct.ratesSource).toBe(
      "In-game Curio List and Rules screens, checked 2026-12-21",
    );
    expect(payout.outcomes).toHaveLength(8);
  });

  it("leaves the odds out of pieces and pools that have none", () => {
    expect(direct.pieces[1]).toEqual({
      key: "name:Old Piece",
      name: "Old Piece",
      quality: "Rare",
      amount: 1,
      duplicate: 4,
      duplicateValue: 4,
    });
    expect([bare.rules, bare.ratesSource, bare.outcomes]).toEqual([
      null,
      null,
      [],
    ]);
  });
});
