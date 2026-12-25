import { describe, expect, it } from "vitest";
import {
  APPLE,
  CARP,
  MEAT,
  TOMATO,
  WHEAT,
  crop,
  dish,
  forage,
} from "./cook-list-fixtures";
import { buildRecipeFinder } from "./recipe-finder";
import type { Entity } from "@/types/game-data";

const pictured = <T extends Entity>(entity: T): T => ({ ...entity, icon: `https://pictures.test/${entity.id}.webp` });
const PLUMP_TOMATO = crop("1", "Plump Tomato", ["Tomato", "Vegetables"], 3);
const MANGO = forage("30", "Mango", ["Fruit"]);

function ingredientsOf(needs: string, entities: Entity[]) {
  const { ingredients } = buildRecipeFinder({
    recipes: [dish("1", "Test Dish", needs)],
    entities,
    cooking: null,
    locale: "eng",
  });
  return (key: string) => ingredients.find((item) => item.key === key);
}

describe("the picture of an ingredient known only by name", () => {
  it("gives a graded item the plain item's picture and keeps its grade", () => {
    const find = ingredientsOf("Tomato (Rare) + Tomato (Stellar)", [PLUMP_TOMATO, TOMATO].map(pictured));
    const icon = pictured(TOMATO).icon;
    expect(find("name:tomato (rare)")).toMatchObject({ grade: 2, icon, art: { id: TOMATO.id, icon } });
    expect(find("name:tomato (stellar)")).toMatchObject({ grade: 3, icon, art: { id: TOMATO.id, icon } });
  });

  it("falls back to a member when the plain item has no picture of its own", () => {
    const find = ingredientsOf("Tomato (Rare)", [TOMATO, pictured(PLUMP_TOMATO)]);
    expect(find("name:tomato (rare)")?.art?.id).toBe(PLUMP_TOMATO.id);
  });

  it("shows a member for a category, whatever its grade", () => {
    const find = ingredientsOf("Fruit + Fruit (Stellar) + Fish (Rare)", [APPLE, CARP].map(pictured));
    expect(find("name:fruit")?.icon).toBe(pictured(APPLE).icon);
    expect(find("name:fruit (stellar)")).toMatchObject({ grade: 3, art: { id: APPLE.id } });
    expect(find("name:fish (rare)")).toMatchObject({ grade: 2, art: { id: CARP.id, category: "fish" } });
  });

  it.each(["", " (Rare)", " (Stellar)"])("shows something the wide slot takes for Produce or Meat%s", (grade) => {
    const key = `name:produce or meat${grade.toLowerCase()}`;
    expect(ingredientsOf(`Produce or Meat${grade}`, [MEAT, TOMATO].map(pictured))(key)?.art?.id).toBe(TOMATO.id);
    expect(ingredientsOf(`Produce or Meat${grade}`, [CARP].map(pictured))(key)?.art?.id).toBe(CARP.id);
  });

  it("leaves an item nothing on the site matches without a picture", () => {
    const mango = ingredientsOf("Mango", [APPLE, WHEAT].map(pictured))("name:mango");
    expect(mango).toEqual({ key: "name:mango", name: "Mango", modes: ["cooking"] });
  });

  it("uses the item itself once the site has it", () => {
    const find = ingredientsOf("Mango", [APPLE, MANGO].map(pictured));
    expect(find("name:mango")).toBeUndefined();
    expect(find(MANGO.id)).toMatchObject({ name: "Mango", kind: "forage", icon: pictured(MANGO).icon });
  });
});
