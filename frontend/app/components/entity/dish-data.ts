import { getFormatter, getTranslations } from "next-intl/server";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { localize } from "@/lib/localize";
import type { DishDetails, DishPriceRange } from "@/types/game-data";

export async function dishMetaSentences(dish: DishDetails, locale: Locale): Promise<string[]> {
  const [t, format] = await Promise.all([getTranslations(), getFormatter()]);
  const range = dish.sellPriceRange;
  const currency = t("profit.dough");
  const price =
    !range || !range.complete || range.min === null || range.max === null
      ? ""
      : range.min === range.max
        ? t("dish.metaPriceOne", { price: format.number(range.min), currency })
        : t("dish.metaPrice", {
            min: format.number(range.min),
            max: format.number(range.max),
            currency,
          });
  const source = dish.source;
  const learned =
    source?.type === "chef"
      ? t("dish.fromChef", { level: source.chefLevel })
      : source?.type === "neighbor"
        ? t("dish.secretFrom", { neighbor: localize(source.neighbor.name, locale) })
        : source?.type === "secret"
          ? t("dish.secret")
          : source?.type === "obtained"
            ? t("dish.obtained", { source: localize(source.text, locale) })
            : "";
  const loved =
    dish.lovedBy.length > 0
      ? t("dish.lovedBy", {
          neighbors: new Intl.ListFormat(HTML_LANG[locale], { type: "conjunction" }).format(
            dish.lovedBy.map((neighbor) => localize(neighbor.name, locale)),
          ),
        })
      : "";
  const cookware = localize(dish.cookware, locale);
  return [price, learned, loved, cookware ? t("dish.cookedIn", { cookware }) : ""].filter(Boolean);
}

export async function dishSentences(dish: DishDetails, locale: Locale): Promise<string[]> {
  const [t, format] = await Promise.all([getTranslations(), getFormatter()]);
  const list = (names: string[]) =>
    new Intl.ListFormat(HTML_LANG[locale], { type: "conjunction" }).format(names);
  const { source } = dish;
  const currency = t("profit.dough");
  const priceSentence = (range: DishPriceRange | undefined) => {
    if (!range) return "";
    const { min, max, complete } = range;
    if (min === null) return t("dish.priceOpen");
    if (max === null) return t("dish.priceFrom", { min: format.number(min), currency });
    if (!complete) {
      return t("dish.priceListed", { min: format.number(min), max: format.number(max), currency });
    }
    return min === max
      ? t("dish.priceExact", { price: format.number(min), currency })
      : t("dish.priceRange", { min: format.number(min), max: format.number(max), currency });
  };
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
    priceSentence(dish.sellPriceRange),
    dish.sellPriceRange && dish.sellPriceBonus !== undefined
      ? t("dish.priceBonus", { bonus: format.number(dish.sellPriceBonus) })
      : "",
    dish.lovedBy.length > 0
      ? t("dish.lovedBy", { neighbors: list(dish.lovedBy.map((neighbor) => localize(neighbor.name, locale))) })
      : "",
  ].filter(Boolean);
}
