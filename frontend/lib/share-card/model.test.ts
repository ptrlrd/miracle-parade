import { describe, expect, it } from "vitest";
import type { Critter, Entity, Neighbor, OutfitSet, Recipe } from "@/types/game-data";
import {
  cardPictureUrl,
  entityCard,
  hoursText,
  refsToResolve,
  shorten,
  textCard,
  type CardContext,
} from "./model";

const WORDS: Record<string, string> = {
  "profit.dough": "Dough",
  "detail.birthday": "Birthday",
  "detail.loves": "Loves",
  "detail.where": "Where",
  "detail.sellPrice": "Sell price",
  "detail.buyPrice": "Shop price",
  "detail.shopListingLimited": "(limited-time offer)",
  "detail.cookedIn": "Cooked in",
  "detail.pieces": "Pieces",
  "shareCard.when": "When",
  "shareCard.ingredients": "Ingredients",
  "common.allDay": "All day",
  "common.anySeason": "Any season",
  "kinds.neighbor": "Neighbor",
  "kinds.outfit-set": "Outfit set",
  "critterCategory.fish": "Fish",
  "season.spring": "Spring",
  "season.summer": "Summer",
};

function translate(key: string, values?: Record<string, string | number>): string {
  if (key === "detail.shopListing") return `${values?.price} ${values?.currency} at ${values?.shop}`;
  if (key === "shareCard.chefLevel") return `Chef Lv. ${values?.level}`;
  if (key === "shareCard.priceRange") return `${values?.min}–${values?.max} ${values?.currency}`;
  if (key === "browse.pieceCount") return `${values?.count} pieces`;
  return WORDS[key] ?? key;
}

function context(resolved: Entity[] = []): CardContext {
  return {
    locale: "eng",
    t: translate,
    number: (value) => value.toLocaleString("en-US"),
    date: (month, day) => `${["", "January", "July"][month === 7 ? 2 : 1]} ${day}`,
    resolved: new Map(resolved.map((entity) => [entity.id, entity])),
  };
}

const ICON = "https://cdn.miracleparade.com/icons/Img_Common_Npc_Avatar1009.webp";

const gift = {
  id: "critter.1",
  slug: "kabuto-beetle",
  kind: "critter",
  catalogNo: 1,
  name: { eng: "Kabuto Beetle" },
  description: {},
  icon: "https://cdn.miracleparade.com/icons/44052_Beetle.webp",
  visibility: "public",
  category: "bug",
  rarity: { value: 3 },
  sellPrice: { value: 120 },
  spawn: [],
} as Critter;

const isaki = {
  id: "neighbor.1009",
  slug: "isaki",
  kind: "neighbor",
  catalogNo: 13,
  name: { eng: "Isaki", jpn: "イサキ" },
  description: { eng: "A beetle trainer." },
  icon: ICON,
  visibility: "public",
  birthday: { value: { month: 7, day: 22 } },
  lovedGifts: [{ id: "critter.1", kind: "critter" }],
  likedGifts: [],
  unlock: { value: null },
  extra: [{ label: { eng: "Role" }, value: { eng: "Beetle Trainer" } }],
} as Neighbor;

describe("share card model", () => {
  it("turns a neighbor into birthday, loved gifts with pictures and role", () => {
    const card = entityCard(isaki, context([gift]));
    expect(card.tone).toBe("neighbors");
    expect(card.eyebrow).toBe("Neighbor");
    expect(card.title).toBe("Isaki");
    expect(card.art).toEqual({
      kind: "picture",
      src: "https://cdn.miracleparade.com/icons/full/Img_Common_Npc_Avatar1009.png",
    });
    expect(card.facts.map((fact) => [fact.label, fact.value])).toEqual([
      ["Birthday", "July 22"],
      ["Loves", "Kabuto Beetle"],
      ["Role", "Beetle Trainer"],
    ]);
    expect(card.facts[1].pictures).toEqual([
      { src: "https://cdn.miracleparade.com/icons/full/44052_Beetle.png", label: "Kabuto Beetle" },
    ]);
  });

  it("names the page language when there is one", () => {
    expect(entityCard(isaki, { ...context([gift]), locale: "jpn" }).title).toBe("イサキ");
  });

  it("skips facts that are not recorded", () => {
    const quiet = { ...isaki, birthday: { value: null }, lovedGifts: [], extra: [] } as Neighbor;
    const card = entityCard(quiet, context());
    expect(card.facts).toEqual([]);
    expect(card.summary).toBe("A beetle trainer.");
  });

  it("shows where, when and price with stars for a fish", () => {
    const fish = {
      ...gift,
      id: "critter.2",
      category: "fish",
      name: { eng: "Calico Koi" },
      rarity: { value: 2 },
      sellPrice: { value: 35 },
      spawn: [{ biomes: [{ id: "planetoid.isles", kind: "planetoid" }], seasons: ["spring", "summer"], hours: [[6, 18]] }],
    } as Critter;
    const isles = { id: "planetoid.isles", kind: "planetoid", name: { eng: "Starsea Islets" } } as Entity;
    const card = entityCard(fish, context([isles]));
    expect(card.eyebrow).toBe("Fish");
    expect(card.facts).toEqual([
      { label: "Where", value: "Starsea Islets" },
      { label: "When", value: "Spring and Summer · 06:00–18:00" },
      { label: "Sell price", value: "35 Dough", stars: 2 },
    ]);
  });

  it("lists dish ingredients, station and price range", () => {
    const dish = {
      id: "recipe.1",
      slug: "mount-veggie-mash",
      kind: "recipe",
      catalogNo: 1,
      name: { eng: "Mount Veggie Mash" },
      description: {},
      icon: "https://cdn.miracleparade.com/icons/mash.webp",
      visibility: "public",
      outputQty: 1,
      materials: [],
      unlock: { value: null },
      extra: [{ label: { eng: "Dish type" }, value: { eng: "Main Dish · Simple" } }],
      dish: {
        slots: [
          {
            label: { eng: "Potato (Rare)" },
            grade: "rare",
            qty: 1,
            options: [
              {
                name: { eng: "Potato" },
                classKey: "potato",
                expandable: false,
                partial: false,
                count: 1,
                fits: [
                  {
                    kind: "forage",
                    id: "forage.1",
                    slug: "potato",
                    name: { eng: "Potato" },
                    icon: "https://cdn.miracleparade.com/icons/potato.webp",
                  },
                ],
              },
            ],
          },
        ],
        related: [],
        lovedBy: [],
        cookware: { eng: "Cooking Pot" },
        source: { type: "chef", chefLevel: 4 },
        sellPriceRange: { min: 62, max: 100, complete: true },
      },
    } as Recipe;
    const card = entityCard(dish, context());
    expect(card.eyebrow).toBe("Main Dish");
    expect(card.facts).toEqual([
      {
        label: "Ingredients",
        value: "Potato (Rare)",
        pictures: [{ src: "https://cdn.miracleparade.com/icons/full/potato.png", label: "Potato (Rare)" }],
      },
      { label: "Cooked in", value: "Cooking Pot · Chef Lv. 4" },
      { label: "Sell price", value: "62–100 Dough" },
    ]);
  });

  it("draws a set without its own icon from its pieces", () => {
    const set = {
      id: "outfit-set.1",
      slug: "gardenia",
      kind: "outfit-set",
      catalogNo: 1,
      name: { eng: "Blossoming Gardenia" },
      description: {},
      visibility: "public",
      pieces: [{ id: "critter.1", kind: "critter" }],
    } as OutfitSet;
    const card = entityCard(set, context([gift]));
    expect(card.art.kind).toBe("pictures");
    expect(card.facts).toEqual([{ label: "Pieces", value: "1 pieces" }]);
  });

  it("asks for the refs a card names", () => {
    expect(refsToResolve(isaki)).toEqual([{ id: "critter.1", kind: "critter" }]);
  });

  it("only accepts pictures the card renderer can draw", () => {
    expect(cardPictureUrl("https://cdn.miracleparade.com/icons/a.webp")).toBe(
      "https://cdn.miracleparade.com/icons/full/a.png",
    );
    expect(cardPictureUrl("https://cdn.miracleparade.com/icons/voyage/map.jpg")).toBe(
      "https://cdn.miracleparade.com/icons/voyage/map.jpg",
    );
    expect(cardPictureUrl("https://example.com/a.gif")).toBeNull();
    expect(cardPictureUrl(undefined)).toBeNull();
  });

  it("shortens long text on a word", () => {
    expect(shorten("one two three four five", 16)).toBe("one two three…");
    expect(shorten("short", 12)).toBe("short");
  });

  it("writes hours as ranges or all day", () => {
    expect(hoursText([[6, 18], [20, 23]], "All day")).toBe("06:00–18:00, 20:00–23:00");
    expect(hoursText([], "All day")).toBe("All day");
  });

  it("builds text cards without empty summaries", () => {
    expect(
      textCard({ tone: "tools", eyebrow: "Tool", title: "Gift finder", summary: "", art: { kind: "drawn", name: "gift" } }),
    ).toEqual({ tone: "tools", eyebrow: "Tool", title: "Gift finder", art: { kind: "drawn", name: "gift" }, facts: [] });
  });

  it("prints a shop price on a furniture card only from a real listing", () => {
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
    const labels = (card: ReturnType<typeof entityCard>) => card.facts.map((fact) => `${fact.label}: ${fact.value}`);
    expect(labels(entityCard(wallpaper, context()))).toEqual(["Sell price: 60 Dough"]);
    const listing = {
      shop: "Loomix Mart",
      sectionId: "loomix-trendy-picks",
      price: 600,
      currency: "Footprint",
      currencyKey: "Footprint",
      temporary: false,
    };
    expect(labels(entityCard(wallpaper, { ...context(), listings: [listing] }))).toEqual([
      "Shop price: 600 Footprint at Loomix Mart",
      "Sell price: 60 Dough",
    ]);
    expect(labels(entityCard(wallpaper, { ...context(), listings: [{ ...listing, temporary: true }] }))[0]).toBe(
      "Shop price: 600 Footprint at Loomix Mart (limited-time offer)",
    );
  });
});
