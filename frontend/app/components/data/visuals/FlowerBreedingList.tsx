import { getTranslations } from "next-intl/server";
import { groupPairings, INITIAL_PAIRINGS } from "@/lib/breeding-groups";
import { FlowerPairGroups } from "./FlowerPairGroups";
import type { DataVisualProps } from "./types";

export async function FlowerBreedingList({ section, locale, lookup }: DataVisualProps) {
  const t = await getTranslations("flowerBreeding");
  const groups = groupPairings(section.rows, locale, (ref) => lookup(ref)?.icon ?? null, t("other"));
  if (groups.length === 0) return null;

  return (
    <FlowerPairGroups
      initial={INITIAL_PAIRINGS}
      groups={groups.map((group) => ({
        ...group,
        rows: group.rows.map((row) => ({
          ...row,
          sentence: t("sentence", { first: row.a.label, second: row.b.label, result: row.result.label }),
        })),
      }))}
    />
  );
}
