import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import messages from "@/messages/eng.json";
import {
  BIOMES,
  CLOTHING_CATEGORIES,
  FURNITURE_CATEGORIES,
  ISLET_TYPES,
  ITEM_CATEGORIES,
} from "@/types/game-data";

const t = createTranslator({ locale: "eng", messages });
const chunks = (text: unknown) => text as string;
const plain = { b: chunks, i: chunks };
const name = "Sample";
const BAD_ARTICLE = /\ba (?=[aeiou])/i;
const RAW_KEY = /[a-z]+\.[a-z]+|\{|\}|undefined/;

const leads: [string, string][] = [
  ...FURNITURE_CATEGORIES.map((category): [string, string] => [
    `furniture ${category}`,
    t.rich("detail.lead.furnitureKind", { ...plain, name, category, kind: category }) as string,
  ]),
  ...CLOTHING_CATEGORIES.map((category): [string, string] => [
    `clothing ${category}`,
    t.rich("detail.lead.clothing", { ...plain, name, noun: t(`detail.clothingNoun.${category}`) }) as string,
  ]),
  ...ITEM_CATEGORIES.map((category): [string, string] => [
    `item ${category}`,
    t.rich(`detail.lead.item.${category}`, { ...plain, name }) as string,
  ]),
  ...ISLET_TYPES.map((type): [string, string] => [
    `islet ${type}`,
    t.rich(`detail.lead.islet.${type}`, { ...plain, name }) as string,
  ]),
  ...ISLET_TYPES.map((type): [string, string] => [
    `placed islet ${type}`,
    t("detail.lead.isletPlaced", { name, noun: t(`detail.lead.isletNoun.${type}`), zone: "Hexia Zone H83" }),
  ]),
  ...BIOMES.filter((biome) => biome !== "unknown").map((biome): [string, string] => [
    `planetoid ${biome}`,
    t.rich("detail.lead.planetoid", { ...plain, name, biome: t(`biome.${biome}`).toLowerCase() }) as string,
  ]),
];

describe("lead sentences", () => {
  it.each(leads)("%s reads naturally", (_label, sentence) => {
    expect(sentence).toContain(name);
    expect(sentence).not.toMatch(BAD_ARTICLE);
    expect(sentence).not.toMatch(RAW_KEY);
    expect(sentence).toMatch(/\.$/);
  });

  it("uses the right article for every furniture category", () => {
    const sentence = (category: string) =>
      t.rich("detail.lead.furnitureKind", { ...plain, name, category, kind: category }) as string;
    expect(sentence("outdoor")).toBe("Sample is an outdoor piece for your home.");
    expect(sentence("fixtures")).toBe("Sample is an interior fixture for your home.");
    expect(sentence("other")).toBe("Sample is a miscellaneous piece for your home.");
    expect(sentence("unlisted")).toBe("Sample is a miscellaneous piece for your home.");
  });

  it("does not call a wardrobe piece a wardrobe piece for the wardrobe", () => {
    const sentence = t.rich("detail.lead.clothing", {
      ...plain,
      name,
      noun: t("detail.clothingNoun.other"),
    }) as string;
    expect(sentence).toBe("Sample is an outfit piece for your wardrobe.");
  });
});
