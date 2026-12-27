import { HTML_LANG } from "@/i18n/locales";
import type { Voice } from "@/i18n/voices";
import { localize } from "@/lib/localize";
import type { OreLead } from "@/lib/ore-lead";
import { articleFor } from "@/lib/where";
import type { Localized } from "@/types/game-data";

export const ORE_SENTENCES = ["where.breakAlways", "where.breakChance", "where.breakOthers", "where.lookOn", "where.moreIslets"];
export const NAMED_ISLETS = 3;

export interface Sentence {
  key: "where.breakAlways" | "where.breakChance" | "where.breakOthers";
  values: Record<string, string>;
}

export function oreSentences(lead: OreLead, name: Localized, { locale, format }: Pick<Voice, "locale" | "format">): Sentence[] {
  const percent = (chance: number) => format.number(chance / 100, { style: "percent", maximumFractionDigits: 2 });
  const names = lead.deposits.map((deposit) => localize(deposit, locale));
  const deposits = new Intl.ListFormat(HTML_LANG[locale], { type: "disjunction" }).format(names);
  const values = { name: localize(name, locale), deposits, article: articleFor(names[0]) };
  return [
    lead.everyHit
      ? { key: "where.breakAlways", values }
      : { key: "where.breakChance", values: { ...values, chance: percent(lead.chance) } },
    ...(lead.otherBest === null ? [] : [{ key: "where.breakOthers" as const, values: { chance: percent(lead.otherBest) } }]),
  ];
}
