import type { Locale } from "@/i18n/locales";
import { listEntities, resolveRefs } from "@/lib/api";
import { getDataTable, type DataCell, type DataSection, type DataTable } from "@/lib/data-tables";
import { rowRefs, shownTable, type ShownCell, type ShownColumn } from "@/lib/data-view";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { ENTITY_KINDS, type Entity, type EntityKind } from "@/types/game-data";

const REF_BATCH = 150;

export interface LoadedSection {
  id: string;
  title: string;
  columns: ShownColumn[];
  rows: ShownCell[][];
  source: DataSection;
}

export interface LoadedTable {
  key: string;
  title: string;
  intro: string;
  sections: LoadedSection[];
  lookup: (id: string) => Entity | undefined;
}

export async function entitiesById(
  rows: Record<string, DataCell>[],
): Promise<(id: string) => Entity | undefined> {
  const ids = rowRefs(rows);
  const batches: string[][] = [];
  for (let at = 0; at < ids.length; at += REF_BATCH) batches.push(ids.slice(at, at + REF_BATCH));
  const found = (
    await Promise.all(
      batches.map((batch) =>
        resolveRefs(
          batch.flatMap((id) => {
            const kind = id.split(".")[0] as EntityKind;
            return (ENTITY_KINDS as readonly string[]).includes(kind) ? [{ kind, id }] : [];
          }),
        ).catch(() => []),
      ),
    )
  ).flat();
  const byId = new Map<string, Entity>(found.map((entity) => [entity.id, entity]));
  return (id) => byId.get(id);
}

export async function loadTable(
  key: string,
  locale: Locale,
  wanted?: readonly string[],
): Promise<LoadedTable | null> {
  const table: DataTable | null = await getDataTable(key).catch(() => null);
  if (!table) return null;
  const chosen = wanted
    ? wanted.flatMap((id) => table.sections.find((section) => section.id === id) ?? [])
    : table.sections;
  const lookup = await entitiesById(chosen.flatMap((section) => section.rows));
  return {
    key,
    title: localize(table.title, locale),
    intro: localize(table.intro ?? {}, locale),
    lookup,
    sections: chosen.map((section) => ({
      id: section.id,
      title: localize(section.title, locale),
      source: section,
      ...shownTable(section.columns, section.rows, locale, lookup),
    })),
  };
}

export async function namedEntities(
  kinds: readonly EntityKind[],
): Promise<(englishName: string) => Entity | undefined> {
  const lists = await Promise.all(kinds.map((kind) => listEntities(kind).catch(() => [])));
  const byName = new Map<string, Entity>();
  for (const entity of lists.flat() as Entity[]) {
    const name = (entity.name.eng ?? "").trim().toLowerCase();
    if (name && !byName.has(name)) byName.set(name, entity);
  }
  return (englishName) => byName.get(englishName.trim().toLowerCase());
}

export function leadWith(
  section: Pick<LoadedSection, "columns" | "rows">,
  key: string,
): Pick<LoadedSection, "columns" | "rows"> {
  const at = section.columns.findIndex((column) => column.key === key);
  if (at <= 0) return { columns: section.columns, rows: section.rows };
  const order = [at, ...section.columns.map((_, index) => index).filter((index) => index !== at)];
  return {
    columns: order.map((index) => section.columns[index]),
    rows: section.rows.map((row) => order.map((index) => row[index])),
  };
}

export function linkNamed<T extends Pick<LoadedSection, "columns" | "rows" | "source">>(
  section: T,
  named: (englishName: string) => Entity | undefined,
): T {
  const rows = section.rows.map((row, at) =>
    row.map((cell, column) => {
      if (!Array.isArray(cell)) return cell;
      const raw = section.source.rows[at]?.[section.columns[column].key];
      if (!Array.isArray(raw)) return cell;
      return cell.map((item, index) => {
        if (item.href) return item;
        const entity = named(raw[index]?.name?.eng ?? "");
        return entity
          ? { ...item, href: entityHref(entity), ...(entity.icon ? { icon: entity.icon } : {}) }
          : item;
      });
    }),
  );
  return { ...section, rows };
}

export function linkTextColumn(
  section: LoadedSection,
  key: string,
  named: (englishName: string) => Entity | undefined,
): LoadedSection {
  const at = section.columns.findIndex((column) => column.key === key);
  if (at < 0) return section;
  const rows = section.rows.map((row, index) => {
    const cell = row[at];
    const raw = section.source.rows[index]?.[key];
    if (typeof cell !== "string" || typeof raw !== "object" || raw === null || Array.isArray(raw)) return row;
    const entity = named(raw.eng ?? "");
    if (!entity) return row;
    return row.map((each, column) =>
      column === at
        ? [{ name: cell, href: entityHref(entity), ...(entity.icon ? { icon: entity.icon } : {}) }]
        : each,
    );
  });
  return { ...section, rows };
}
