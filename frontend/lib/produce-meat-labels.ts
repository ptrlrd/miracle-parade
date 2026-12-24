import { LOCALES, type Locale } from "@/i18n/locales";
import { messagesFor } from "@/i18n/messages";
import { relabelIngredientText, relabelSlots, type SlotLabelTable, type SlotLabels } from "@/lib/produce-meat";
import type { Recipe } from "@/types/game-data";

let table: Promise<SlotLabelTable> | undefined;

export function slotLabelTable(): Promise<SlotLabelTable> {
  table ??= Promise.all(
    LOCALES.map(async (locale: Locale) => {
      const names = (await messagesFor(locale)).produceMeat as SlotLabels;
      return [locale, names] as const;
    }),
  ).then((rows) => Object.fromEntries(rows));
  return table;
}

export async function relabelRecipes<T extends { kind: string }>(list: T[]): Promise<T[]> {
  if (!list.some((entity) => entity.kind === "recipe")) return list;
  const labels = await slotLabelTable();
  return list.map((entity) => {
    if (entity.kind !== "recipe") return entity;
    const recipe = entity as unknown as Recipe;
    const extra = recipe.extra?.map((row) =>
      (row.label.eng ?? "").trim().toLowerCase() === "ingredients"
        ? { ...row, value: relabelIngredientText(row.value, labels) }
        : row,
    );
    const dish = recipe.dish ? { ...recipe.dish, slots: relabelSlots(recipe.dish.slots, labels) } : undefined;
    return { ...recipe, ...(extra ? { extra } : {}), ...(dish ? { dish } : {}) } as unknown as T;
  });
}
