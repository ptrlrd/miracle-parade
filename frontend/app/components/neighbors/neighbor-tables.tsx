import type { ItemsContext } from "@/app/components/entity/data-sections";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { getDataTable, type DataSection, type DataTable } from "@/lib/data-tables";
import { resolveRefs } from "@/lib/api";
import { rowRefs } from "@/lib/data-view";
import type { Entity, EntityKind } from "@/types/game-data";

const REF_BATCH = 150;

export interface NeighborTables {
  ctx: ItemsContext;
  table: (key: string) => DataTable | null;
  section: (key: string, id: string) => DataSection | null;
}

export async function loadNeighborTables(
  locale: Locale,
  keys: readonly string[],
): Promise<NeighborTables> {
  const loaded = await Promise.all(keys.map(async (key) => [key, await getDataTable(key)] as const));
  const tables = new Map(loaded);
  const rows = loaded.flatMap(([, table]) => table?.sections.flatMap((section) => section.rows) ?? []);
  const ids = rowRefs(rows);
  const batches: string[][] = [];
  for (let at = 0; at < ids.length; at += REF_BATCH) batches.push(ids.slice(at, at + REF_BATCH));
  const entities = (
    await Promise.all(
      batches.map((batch) =>
        resolveRefs(batch.map((id) => ({ kind: id.split(".")[0] as EntityKind, id }))),
      ),
    )
  ).flat();
  const byId = new Map<string, Entity>(entities.map((entity) => [entity.id, entity]));
  return {
    ctx: { locale, lookup: (id) => byId.get(id), number: new Intl.NumberFormat(HTML_LANG[locale]) },
    table: (key) => tables.get(key) ?? null,
    section: (key, id) => tables.get(key)?.sections.find((section) => section.id === id) ?? null,
  };
}
