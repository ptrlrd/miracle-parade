import { namedEntities } from "@/lib/data-blocks";
import { getDataTable, type DataItem } from "@/lib/data-tables";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { ARBOR_SECTION, ARBOR_TABLE } from "@/lib/luca-arbor";
import { arborKind, groupArborRows, type ArborItem, type ArborViewLevel } from "@/lib/luca-arbor-view";
import { arborNodeTarget, arborRows, REWARD_SECTION } from "@/lib/luca-arbor-rows";
import type { Locale } from "@/i18n/locales";
import type { Entity } from "@/types/game-data";

export interface ArborView {
  levels: ArborViewLevel[];
  costLabel: string;
  rewardLabel: string;
}

export async function getArborView(locale: Locale): Promise<ArborView> {
  const table = await getDataTable(ARBOR_TABLE).catch(() => null);
  const rows = arborRows(table, locale);
  if (!table || rows.length === 0) return { levels: [], costLabel: "", rewardLabel: "" };
  const named = await namedEntities(["forage", "currency"]);
  const label = (sectionId: string, key: string) => {
    const column = table.sections.find((each) => each.id === sectionId)?.columns.find((each) => each.key === key);
    return column ? localize(column.label, locale) : "";
  };
  const linked = (name: string, entity: Entity | undefined) => ({
    name,
    ...(entity ? { href: entityHref(entity) } : {}),
    ...(entity?.icon ? { icon: entity.icon } : {}),
  });
  const items = (list: DataItem[]): ArborItem[] =>
    list.map((item) => ({
      ...linked(localize(item.name, locale), named(item.name.eng ?? "")),
      ...(item.qty !== undefined ? { qty: item.qty } : {}),
    }));
  const levels = groupArborRows(
    rows.map((row) => {
      const target = arborNodeTarget(row.english);
      const entity = target && target.kind !== "page" ? named(target.englishName) : undefined;
      const node = linked(row.name, entity);
      return {
        level: row.level,
        reward: items(row.reward),
        option: {
          ...node,
          ...(target?.kind === "page" ? { href: target.href } : {}),
          kind: arborKind(row.english),
          milestone: row.milestone,
          cost: items(row.cost),
        },
      };
    }),
  );
  return { levels, costLabel: label(ARBOR_SECTION, "cost"), rewardLabel: label(REWARD_SECTION, "reward") };
}
