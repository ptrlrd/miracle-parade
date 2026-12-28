import { describe, expect, it } from "vitest";
import { currencyTerms } from "@/lib/currency-terms";
import type { DataTable } from "@/lib/data-tables";
import { isSaid } from "@/lib/lead-line";
import { onlyPublic } from "@/lib/public-rows";
import type { Banner } from "@/types/game-data";

const table = (sections: Record<string, object[]>) =>
  ({ sections: Object.entries(sections).map(([id, rows]) => ({ id, title: {}, columns: [], rows })) }) as unknown as DataTable;
const paid = (name: string, qty?: number) => [{ name: { eng: name }, ...(qty ? { qty } : {}) }];
const banner = (name: string, section: string) =>
  ({ slug: name.toLowerCase(), name: { eng: name }, tables: [{ table: "starsea-call-pools", section }] }) as unknown as Banner;
const sold = (ref: string | null, name: string, price: number, currency: string, more: object = {}) => ({
  item: [{ name: { eng: name }, ...(ref ? { ref } : {}) }],
  price,
  currency: paid(currency),
  ...more,
});
const said = (lines: ReturnType<typeof currencyTerms>["earn"]) =>
  Object.fromEntries(lines.flatMap((line) => (isSaid(line) ? [[line.key.split(".")[1], line.values ?? {}]] : [])));

describe("currencies that calls pay out", () => {
  const pools = {
    "starsea-call-pools": table({
      "pool-1": [{ item: paid("Yarn", 100) }, { item: paid("Yarn", 5) }],
      "pool-2": [{ item: paid("Block", 100) }],
      "exchange-1": [sold("clothing.1", "Dress", 200, "Yarn", { limit: 1 }), sold("clothing.2", "Eyes", 70, "Yarn", { limit: 1 })],
      "exchange-2": [
        sold("furniture.1", "Bench", 116, "Block"),
        sold("furniture.2", "Fence", 30, "Block"),
        sold("recipe.1", "Inspo Card: Fence", 70, "Block"),
        sold("recipe.2", "Inspo Card: Bench", 70, "Block"),
      ],
    }),
  };
  const banners = [banner("Waltz", "pool-1"), banner("Star", "pool-2")];

  it("says what a call pays, what a piece costs and that there are no duplicates", () => {
    const { earn, spend, qualities } = currencyTerms("Yarn", pools, banners);
    expect(said(earn)).toEqual({ callPays: { min: 5, max: 100, name: "Yarn" }, noDuplicates: { name: "Yarn" } });
    expect(earn[0]).toMatchObject({ links: { pools: [{ text: { eng: "Waltz" }, href: "/starsea-call/waltz" }] } });
    expect(said(spend)).toEqual({ pieceOnce: { prices: "70 or 200", name: "Yarn" }, oneOfEach: { count: 2, total: 270, pools: 1, name: "Yarn" }, keeps: {} });
    expect(qualities).toEqual([]);
  });

  it("keeps the recipe cards apart from the pieces and does not claim a limit that is not there", () => {
    const spend = said(currencyTerms("Block", pools, banners).spend);
    expect(spend).toMatchObject({
      piece: { prices: "30 or 116", name: "Blocks" },
      oneOfEach: { count: 2, total: 146 },
      alsoSold: { items: "Inspo Cards for Fence and Bench (70 each)" },
    });
    expect(spend).not.toHaveProperty("pieceOnce");
  });

  it("drops a row whose piece is hidden, from the prices and from the totals", () => {
    const shown = { "starsea-call-pools": onlyPublic(pools["starsea-call-pools"], (id) => id !== "clothing.1") };
    const spend = said(currencyTerms("Yarn", shown, banners).spend);
    expect(spend).toMatchObject({ pieceOnce: { prices: "70" }, oneOfEach: { count: 1, total: 70 } });
    expect(JSON.stringify(spend)).not.toContain("200");
  });
});

describe("currencies that duplicates turn into", () => {
  const given = (ref: string, quality: string, duplicate: number) => ({ item: [{ ref, name: { eng: ref } }], quality: { eng: quality }, duplicate });
  const row = (ref: string, quality: string, price: number) => sold(ref, ref, price, "Curio Cloth", { limit: 1, quality: { eng: quality } });
  const tables = {
    "starsea-call-pools": table({
      "pool-1": [given("clothing.1", "Miracle", 20), given("clothing.2", "Stellar", 15), given("clothing.3", "Stellar", 10), given("clothing.4", "Rare", 4)],
      "exchange-1": [
        row("clothing.1", "Miracle", 220),
        row("clothing.2", "Stellar", 170),
        row("clothing.3", "Stellar", 60),
        row("clothing.4", "Rare", 20),
        sold(null, "Spellbubble", 15, "Curio Cloth", { quality: { eng: "Stellar" } }),
      ],
    }),
  };

  it("lists what a duplicate gives and a piece costs for each quality", () => {
    const { earn, spend, qualities } = currencyTerms("Curio Cloth", tables, [banner("Galactic", "pool-1")]);
    expect(said(earn)).toEqual({ duplicate: { name: "Curio Cloth" } });
    expect(qualities).toEqual([
      { quality: { eng: "Miracle" }, gives: [20], costs: [220] },
      { quality: { eng: "Stellar" }, gives: [15, 10], costs: [170, 60] },
      { quality: { eng: "Rare" }, gives: [4], costs: [20] },
    ]);
    expect(said(spend)).toEqual({ set: { count: 3, total: 450, name: "Curio Cloth" }, alsoSold: { items: "Spellbubble (15)" }, keeps: {} });
  });
});

describe("Omni-Vouchers and Kudos Jelly", () => {
  it("adds up the milestones and the shop", () => {
    const step = (category: string, qty: number) => ({ category: { eng: category }, reward: paid("Omni-Voucher", qty) });
    const { earn, spend } = currencyTerms(
      "Omni-Voucher",
      {
        omnidex: table({ "collection-milestones": [step("Fish", 10), step("Fish", 15), step("Crops", 5), { category: { eng: "Fish" }, reward: paid("Rod", 1) }] }),
        "season-of-snowfall": table({ omnidex: [{ entries: 5, reward: paid("Omni-Voucher", 5) }, { entries: 15, reward: paid("Omni-Voucher", 10) }, { entries: 48, reward: paid("Tome", 1) }] }),
        "neighbor-services": table({ giftarium: [{ price: paid("Omni-Voucher", 25) }, { price: paid("Omni-Voucher", 120) }] }),
      },
      [],
    );
    expect(said(earn)).toEqual({ milestones: { total: 30, list: "Fish 25, Crops 5" }, seasonMilestones: { total: 15, steps: "5 and 15" } });
    expect(said(spend)).toEqual({ giftarium: { count: 2, min: 25, max: 120, total: 145 } });
  });

  it("says how Kudos Jelly is earned and nothing about prices", () => {
    const like = (likes: number, qty: number) => ({ likes, rewards: paid("Kudos Jelly", qty) });
    const { earn, spend } = currencyTerms(
      "Kudos Jelly",
      {
        "ranks-and-collectibles": table({ "minicorner-like-rewards": [like(10, 10), like(25, 10), like(50, 20)] }),
        letters: table({ "from-others": [{ from: { eng: "MiniCorner" }, gift: paid("Kudos Jelly", 10) }] }),
      },
      [],
    );
    expect(said(earn)).toEqual({ likes: { total: 40, list: "10 at 10 Likes, 10 more at 25, and 20 more at 50" }, joining: { paid: 10 } });
    expect(spend).toEqual([]);
  });

  it("stays quiet without data and for every other currency", () => {
    for (const name of ["Omni-Voucher", "Kudos Jelly", "Yarn", "Curio Block", "Dough", undefined]) {
      expect(currencyTerms(name, {}, [])).toEqual({ earn: [], spend: [], qualities: [] });
    }
  });
});
