import { getFormatter, getTranslations } from "next-intl/server";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { getBacklinks, refOf, resolveRef, type BacklinkGroup } from "@/lib/api";
import { getDataTable } from "@/lib/data-tables";
import {
  BOND_TABLE,
  COOKING_TABLE,
  dishFactsOf,
  dishSlots,
  secretGiver,
  topPriceBonus,
  type DishFacts,
  type DishSlot,
} from "@/lib/dish-page";
import { localize } from "@/lib/localize";
import type { Critter, Entity, Recipe } from "@/types/game-data";

export interface DishData {
  slots: DishSlot[];
  facts: DishFacts;
  bonus: number | null;
  giver: Entity | null;
  lovers: Entity[];
  creatures: Critter[];
}

export async function loadDish(recipe: Recipe, locale: Locale, known?: BacklinkGroup[]): Promise<DishData> {
  const [cooking, bonds, backlinks] = await Promise.all([
    getDataTable(COOKING_TABLE),
    getDataTable(BOND_TABLE),
    known ?? getBacklinks(refOf(recipe)),
  ]);
  const giverId = secretGiver(bonds, recipe.id);
  const linked = (relation: string) =>
    backlinks.find((group) => group.relation === relation)?.entities ?? [];
  return {
    slots: dishSlots(recipe, locale),
    facts: dishFactsOf(recipe, cooking),
    bonus: topPriceBonus(cooking),
    giver: giverId ? await resolveRef({ kind: "neighbor", id: giverId }) : null,
    lovers: linked("lovedBy"),
    creatures: linked("cookedWith").filter((entity): entity is Critter => entity.kind === "critter"),
  };
}

export async function dishSentences(dish: DishData, locale: Locale): Promise<string[]> {
  const [t, format] = await Promise.all([getTranslations(), getFormatter()]);
  const list = (names: string[]) =>
    new Intl.ListFormat(HTML_LANG[locale], { type: "conjunction" }).format(names);
  const { facts } = dish;
  const cookware = localize(facts.cookware, locale);
  const source = localize(facts.obtained, locale);
  return [
    dish.slots.length > 0 ? t("dish.needs", { slots: list(dish.slots.map((slot) => slot.label)) }) : "",
    cookware ? t("dish.cookedIn", { cookware }) : "",
    dish.giver
      ? t("dish.secretFrom", { neighbor: localize(dish.giver.name, locale) })
      : source
        ? t("dish.obtained", { source })
        : facts.secret
          ? t("dish.secret")
          : facts.chef !== undefined
            ? t("dish.fromChef", { level: facts.chef })
            : "",
    facts.price !== undefined ? t("detail.lead.sells", { price: format.number(facts.price) }) : "",
    facts.price !== undefined && dish.bonus !== null ? t("dish.priceBonus", { bonus: format.number(dish.bonus) }) : "",
    dish.lovers.length > 0
      ? t("dish.lovedBy", { neighbors: list(dish.lovers.map((neighbor) => localize(neighbor.name, locale))) })
      : "",
  ].filter(Boolean);
}
