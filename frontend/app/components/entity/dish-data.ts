import { getFormatter, getTranslations } from "next-intl/server";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { localize } from "@/lib/localize";
import type { DishDetails } from "@/types/game-data";

export async function dishSentences(dish: DishDetails, locale: Locale): Promise<string[]> {
  const [t, format] = await Promise.all([getTranslations(), getFormatter()]);
  const list = (names: string[]) =>
    new Intl.ListFormat(HTML_LANG[locale], { type: "conjunction" }).format(names);
  const { source } = dish;
  const cookware = localize(dish.cookware, locale);
  const obtained =
    source?.type === "neighbor"
      ? t("dish.secretFrom", { neighbor: localize(source.neighbor.name, locale) })
      : source?.type === "obtained"
        ? t("dish.obtained", { source: localize(source.text, locale) })
        : source?.type === "secret"
          ? t("dish.secret")
          : source?.type === "chef"
            ? t("dish.fromChef", { level: source.chefLevel })
            : "";
  return [
    dish.slots.length > 0
      ? t("dish.needs", { slots: list(dish.slots.map((slot) => localize(slot.label, locale))) })
      : "",
    cookware ? t("dish.cookedIn", { cookware }) : "",
    obtained,
    dish.sellPrice !== undefined ? t("detail.lead.sells", { price: format.number(dish.sellPrice) }) : "",
    dish.sellPrice !== undefined && dish.sellPriceBonus !== undefined
      ? t("dish.priceBonus", { bonus: format.number(dish.sellPriceBonus) })
      : "",
    dish.lovedBy.length > 0
      ? t("dish.lovedBy", { neighbors: list(dish.lovedBy.map((neighbor) => localize(neighbor.name, locale))) })
      : "",
  ].filter(Boolean);
}
