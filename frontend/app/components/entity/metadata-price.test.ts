import { beforeEach, describe, expect, it, vi } from "vitest";

const mentions = vi.hoisted(() => ({ current: [] as unknown[] }));

vi.mock("next-intl/server", () => {
  const t = Object.assign(
    (key: string, values?: { ingredients?: string }) => (values?.ingredients ? `${key}: ${values.ingredients}.` : key),
    {
      markup: (key: string, values?: { shop?: () => string; price?: string }) =>
        values?.shop ? `${key}: ${values.shop()} ${values.price}` : key,
    },
  );
  return { getTranslations: async () => t, getLocale: async () => "eng" };
});
vi.mock("@/i18n/server-format", () => ({
  getSiteFormatter: async () => ({ number: (value: number) => value.toLocaleString("en-US") }),
}));
vi.mock("@/lib/api", () => ({
  resolveRef: async () => null,
  resolveRefs: async () => [],
  resolveRefsInOrder: async () => [],
}));
vi.mock("@/lib/data-tables", () => ({
  getDataMentions: async () => mentions.current,
  getDataTable: async () => null,
}));

import type { Entity, Recipe } from "@/types/game-data";
import { dishDescription, entityDescription } from "./metadata";

const wallpaper = {
  id: "furniture.2449",
  slug: "starry-surprise-night-wallpaper",
  kind: "furniture",
  catalogNo: 1,
  name: { eng: "Starry Surprise Night Wallpaper" },
  description: {},
  visibility: "public",
  category: "fixtures",
  setTheme: { value: null },
  size: { value: null },
  buyPrice: { value: 1090 },
  sellPrice: { value: 60 },
} as unknown as Entity;

const shelf = {
  key: "shops",
  title: { eng: "Shops" },
  section: { id: "loomix-trendy-picks", title: { eng: "Loomix Mart: Trendy Picks" }, columns: [] },
  rows: [{ price: 600, currency: { eng: "Footprint" } }],
};

describe("page description prices", () => {
  beforeEach(() => {
    mentions.current = [];
  });

  it("does not print the generic list price as a shop price", async () => {
    const text = await entityDescription(wallpaper, "eng");
    expect(text).not.toContain("1,090");
    expect(text).not.toContain("detail.buyPrice");
  });

  it("names the shop, price and currency of the real listing only", async () => {
    mentions.current = [shelf];
    const text = await entityDescription(wallpaper, "eng");
    expect(text).toContain("Loomix Mart (600 Footprints)");
    expect(text).not.toContain("1,090");
  });
});

describe("where a piece comes from in the page description", () => {
  const dress = {
    ...wallpaper,
    id: "clothing.60328",
    kind: "clothing",
    extra: [{ label: { eng: "Obtained from" }, value: { eng: "Loomix Mart" } }],
  } as unknown as Entity;
  const sold = (id: string, title: string, price: number | null) => ({
    ...shelf,
    section: { id, title: { eng: title }, columns: [] },
    rows: [
      {
        item: [{ ref: "clothing.60328", name: { eng: "Dress" } }],
        ...(price === null ? { chance: 7.1 } : { price, currency: { eng: "Token" } }),
      },
    ],
  });
  const wardrobe = sold("wardrobe", "Neighbor Wardrobe", 1070);
  const box = sold("box-contents", "Gift and apparel boxes: what is inside", null);

  it("names the player's source and says the wardrobe is for Neighbors", async () => {
    mentions.current = [wardrobe, box];
    const text = await entityDescription(dress, "eng");
    expect(text).toContain("Obtained from: Loomix Mart. detail.soldForNeighbors: Neighbor Wardrobe 1,070");
    expect(text).not.toContain("itemFinder.types.shop");
  });

  it("does not call the list of box contents a shop", async () => {
    mentions.current = [box];
    const text = await entityDescription(dress, "eng");
    expect(text).toContain("Obtained from: Loomix Mart");
    expect(text).not.toContain("Gift and apparel boxes");
  });

  it("keeps the player's own shop as the one it names", async () => {
    mentions.current = [wardrobe, sold("glenn-tops", "Glenn's Goods: Tops", 900)];
    const text = await entityDescription(dress, "eng");
    expect(text).toContain("itemFinder.types.shop: Glenn's Goods (900 Tokens)");
    expect(text).not.toContain("soldForNeighbors");
  });
});

describe("dish description", () => {
  const dish = (ingredients?: string) =>
    ({
      ...wallpaper,
      id: "recipe.2040021",
      slug: "miracle-feast-mega-skewer",
      kind: "recipe",
      materials: [],
      extra: [
        { label: { eng: "Quality" }, value: { eng: "Stellar" } },
        ...(ingredients === undefined ? [] : [{ label: { eng: "Ingredients" }, value: { eng: ingredients } }]),
      ],
    }) as unknown as Recipe;

  it.each([["no ingredient row", undefined], ["an empty row", ""], ["a blank row", "  "]])(
    "says what the dish is instead of an empty list with %s",
    async (_name, ingredients) => {
      const text = await dishDescription(dish(ingredients), "Miracle Feast Mega Skewer", "eng");
      expect(text).toBe("detail.lead.dishPlain");
    },
  );

  it("lists the ingredients when they are known", async () => {
    const text = await dishDescription(dish("Any Fish ×2"), "Grilled Fish", "eng");
    expect(text).toBe("dish.metaLead: Any Fish ×2.");
  });
});
