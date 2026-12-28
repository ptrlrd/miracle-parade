import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl/server", () => ({}));
vi.mock("@/lib/api", () => ({}));
vi.mock("@/lib/data-tables", () => ({}));

import {
  isDish,
  neighborTitleKey,
  shopSentence,
  sourceSentences,
  tableSentences,
  withoutRepeats,
  withoutStatedSources,
} from "./metadata";

const shelf = (id: string, title: Record<string, string>, row: Record<string, unknown>) => ({
  key: "shops",
  title: { eng: "Shops" },
  section: { id, title, columns: [] },
  rows: [row],
});
const number = (value: number) => value.toLocaleString("en-US");

describe("shop sentence in page summaries", () => {
  it("names the shop and the price", () => {
    const mentions = [
      shelf("glenn-offers", { eng: "Glenn's Goods: Temporary half-price offers" }, { price: 210 }),
      shelf(
        "glenn-home-goods",
        { eng: "Glenn's Goods: Home goods and decor", jpn: "グレンの雑貨店：雑貨とデコ" },
        { price: 1420, currency: { eng: "Dough", jpn: "ドウ" } },
      ),
    ];
    expect(shopSentence(mentions as never, "Sold at", "eng", number)).toBe(
      "Sold at: Glenn's Goods (1,420 Dough)",
    );
    expect(shopSentence(mentions as never, "販売", "jpn", number)).toBe("販売: グレンの雑貨店 (1,420 ドウ)");
  });

  it("skips free first purchases and prices the regular listing", () => {
    const mentions = [
      {
        ...shelf("loomix-star-anchor", { eng: "Loomix Mart Daily New: Star Anchor" }, {}),
        rows: [
          { price: 0, currency: { eng: "Footprint" } },
          { price: 300, currency: { eng: "Footprint" } },
        ],
      },
    ];
    expect(shopSentence(mentions as never, "Sold at", "eng", number)).toBe(
      "Sold at: Loomix Mart Daily New (300 Footprints)",
    );
  });

  it("leaves the price out when every listing is zero", () => {
    const mentions = [
      { ...shelf("free-gift", { eng: "Loomix Mart: Gift" }, {}), rows: [{ price: 0, currency: { eng: "Footprint" } }] },
    ];
    expect(shopSentence(mentions as never, "Sold at", "eng", number)).toBe("Sold at: Loomix Mart");
  });

  it("says nothing when no shop sells it", () => {
    const vignette = { ...shelf("story", { eng: "Story" }, {}), key: "vignettes" };
    expect(shopSentence([vignette] as never, "Sold at", "eng", number)).toBe("");
    expect(shopSentence([], "Sold at", "eng", number)).toBe("");
  });
});

describe("table sources in page summaries", () => {
  const mention = (key: string, title: string, id: string, part: string) => ({
    key,
    title: { eng: title },
    section: { id, title: { eng: part }, columns: [] },
    rows: [],
  });

  it("names the pool or reward table an item comes from", () => {
    const mentions = [
      mention("outfit-sets", "Outfit sets", "sets", "Sets"),
      mention("starsea-call-pools", "Starsea Call pools", "exchange-10003", "Floradise exchange"),
      mention("starsea-call-pools", "Starsea Call pools", "pool-10003", "Floradise"),
      mention("neighbor-keepsakes", "Neighbor Keepsakes", "keepsakes", "Neighbor Keepsakes"),
      mention("traffic-quiz", "Starsea Traffic Quiz", "prizes", "Prizes"),
    ];
    expect(tableSentences(mentions as never, "eng")).toEqual([
      "Starsea Call pools: Floradise",
      "Neighbor Keepsakes",
    ]);
  });

  it("falls back to the exchange counter when the item is not in the pool itself", () => {
    const mentions = [
      mention("starsea-call-pools", "Starsea Call pools", "exchange-10003", "Floradise exchange"),
    ];
    expect(tableSentences(mentions as never, "eng")).toEqual([
      "Starsea Call pools: Floradise exchange",
    ]);
  });

  it("never prints the name of a facts table as if it were a source", () => {
    const mentions = [
      mention("growth-stages", "Growth stages", "chopping", "Chopping drops"),
      mention("growth-stages", "Growth stages", "trees", "Trees"),
      mention("crop-grades", "Crop grades", "eggplant", "Eggplant"),
      mention("islets", "Islets", "hexia-h83", "Hexia Zone H83"),
    ];
    expect(tableSentences(mentions as never, "eng")).toEqual([]);
  });

  it("ignores tables that do not say how to get an item", () => {
    const mentions = [
      mention("growth-stages", "Growth stages", "flowers", "Flowers"),
      mention("traffic-quiz", "Starsea Traffic Quiz", "questions", "Questions and answers"),
    ];
    expect(tableSentences(mentions as never, "eng")).toEqual([]);
  });
});

describe("repeated sources in page summaries", () => {
  const entity = (rows: { label: string; value: string }[]) =>
    ({ extra: rows.map((row) => ({ label: { eng: row.label }, value: { eng: row.value } })) }) as never;

  it("states a table source once when the data row names it too", () => {
    const sources = sourceSentences(entity([{ label: "Obtained from", value: "Neighbor Keepsakes" }]), "eng");
    expect(withoutRepeats(["Neighbor Keepsakes", "Floradise"], sources)).toEqual(["Floradise"]);
  });

  it("keeps a source row the summary does not already say", () => {
    const sources = sourceSentences(entity([{ label: "Obtained from", value: "Garden Party" }]), "eng");
    expect(withoutRepeats(["Neighbor Keepsakes"], sources)).toEqual(["Neighbor Keepsakes"]);
  });

  it("drops the how-to-get row when the shop sentence already names the shop", () => {
    const rows = entity([{ label: "How to get", value: "Glenn's Goods: 130 Dough" }]);
    expect(sourceSentences(rows, "eng", "Glenn's Goods")).toEqual([]);
    expect(sourceSentences(rows, "eng")).toEqual(["How to get: Glenn's Goods: 130 Dough"]);
  });

  it("treats a shop and its daily section as the same shop", () => {
    const rows = entity([{ label: "How to get", value: "Loomix Mart: 300 Footprint" }]);
    expect(sourceSentences(rows, "eng", "Loomix Mart Daily New")).toEqual([]);
    expect(sourceSentences(rows, "eng", "Glenn's Goods")).toEqual(["How to get: Loomix Mart: 300 Footprint"]);
  });

  it("says a source once when the table sentence already names it", () => {
    const sources = ["Obtained from: Neighbor Keepsakes"];
    expect(withoutStatedSources(sources, ["Season of Snowfall: Neighbor Keepsakes"])).toEqual([]);
    expect(withoutStatedSources(sources, ["Floradise"])).toEqual(sources);
  });
});

describe("neighbor page titles", () => {
  const neighbor = (birthday: boolean, gifts: number) =>
    ({
      kind: "neighbor",
      birthday: { value: birthday ? { day: 1, month: 5 } : null },
      lovedGifts: Array.from({ length: gifts }, (_, at) => ({ kind: "forage", id: `forage.${at}` })),
    }) as never;

  it("only promises what the page has", () => {
    expect(neighborTitleKey(neighbor(true, 3))).toBe("dish.neighborTitle");
    expect(neighborTitleKey(neighbor(true, 0))).toBe("dish.neighborBirthdayTitle");
    expect(neighborTitleKey(neighbor(false, 2))).toBe("dish.neighborGiftsTitle");
    expect(neighborTitleKey(neighbor(false, 0))).toBeNull();
  });
});

describe("dish detection", () => {
  const recipe = (id: string, extra: unknown[], materials: unknown[] = []) =>
    ({ kind: "recipe", id, materials, extra }) as unknown as Parameters<typeof isDish>[0];

  it("counts a Miracle Feast with no ingredient row as a dish", () => {
    expect(isDish(recipe("recipe.2040020", []))).toBe(true);
  });

  it("counts a recipe with an ingredient row as a dish and a crafting recipe as one that is not", () => {
    expect(isDish(recipe("recipe.1", [{ label: { eng: "Ingredients" }, value: { eng: "Fish" } }]))).toBe(true);
    expect(isDish(recipe("recipe.3010001", [], [{}]))).toBe(false);
    expect(isDish(recipe("recipe.3010001", []))).toBe(false);
  });
});
