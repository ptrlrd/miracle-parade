import { beforeEach, describe, expect, it, vi } from "vitest";

const mentions = vi.hoisted(() => ({ current: [] as unknown[] }));

vi.mock("next-intl/server", () => {
  const t = Object.assign((key: string) => key, { markup: (key: string) => key });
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
vi.mock("@/lib/data-tables", () => ({ getDataMentions: async () => mentions.current }));

import type { Entity } from "@/types/game-data";
import { entityDescription } from "./metadata";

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
    expect(text).toContain("Loomix Mart (600 Footprint)");
    expect(text).not.toContain("1,090");
  });
});
