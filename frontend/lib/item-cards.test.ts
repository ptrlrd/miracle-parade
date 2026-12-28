import { describe, expect, it } from "vitest";
import type { DataTable } from "@/lib/data-tables";
import { itemFacts } from "@/lib/item-cards";
import type { Entity, Item } from "@/types/game-data";

const row = (label: string, value: string) => ({ label: { eng: label }, value: { eng: value } });
const item = (id: string, name: string, extra: ReturnType<typeof row>[] = []) => ({ id, kind: "item", name: { eng: name }, extra }) as unknown as Item;
const plant = (name: string, seed: string, grade: string) =>
  ({ id: name, kind: "crop", name: { eng: name }, extra: [row("Grown from", seed), row("Grade", grade)] }) as unknown as Entity;
const sold = (name: string, price: number, currency: string) => ({ item: [{ name: { eng: name } }], price, currency: { eng: currency } });
const shops: DataTable = {
  title: {},
  sections: [
    { id: "glenn-crop-seeds", title: { eng: "Glenn's Goods: Crop seeds" }, columns: [], rows: [sold("Tomato Seeds", 2, "Dough"), sold("Rope", 0, "Dough"), sold("Rope", 10, "Dough")] },
    { id: "glenn-offers", title: { eng: "Glenn's Goods: Temporary offers" }, columns: [], rows: [sold("Rope", 5, "Dough")] },
    { id: "prize-kiosk-82", title: { eng: "Prize Kiosk: Clothing" }, columns: [], rows: [sold("Hat Box", 30, "Bazaar Jelly")] },
    { id: "box-contents", title: {}, columns: [], rows: [1, 2].map((n) => ({ box: [{ ref: "item.box", name: {} }], item: [{ ref: `clothing.${n}`, name: {} }] })) },
  ],
};
const facts = itemFacts(
  [
    item("item.seed", "Tomato Seeds"),
    item("item.box", "Hat Box"),
    item("item.rope", "Rope"),
    item("item.shovel", "Shovel", [row("Obtained from", "Memo Task Reward")]),
    item("item.skin", "Starry Shovel", [row("Obtained from", "Starsea Call: Astral banner, or 20 Curio Cloth; Loomix Mart")]),
    item("item.plain", "Flowerfield Mattock"),
  ],
  [plant("Stunted Tomato", "Tomato Seeds", "Stunted"), plant("Tomato", "Tomato Seeds", "Regular")],
  shops,
  "eng",
);

describe("the one fact on an item card", () => {
  it("counts what a box can hold and names its price", () => {
    expect(facts.get("item.box")).toMatchObject({ type: "box", count: 2, price: { amount: 30, currency: "Bazaar Jellies" } });
  });

  it("names the regular crop a seed grows", () => {
    expect(facts.get("item.seed")).toMatchObject({ type: "seed", crop: "Tomato", price: { amount: 2 } });
  });

  it("names the shop at its regular price, not a free first one or a temporary offer", () => {
    expect(facts.get("item.rope")).toEqual({ type: "shop", price: { shop: "Glenn's Goods", amount: 10, currency: "Dough" } });
  });

  it("falls back to the first source, shortened when the game has a long name for it", () => {
    expect(facts.get("item.shovel")).toMatchObject({ type: "source", short: { key: "memo" } });
    expect(facts.get("item.skin")).toMatchObject({ type: "source", short: { key: "starseaCall" } });
  });

  it("has none for an item we know nothing about, so the card keeps its category", () => {
    expect(facts.has("item.plain")).toBe(false);
  });
});
