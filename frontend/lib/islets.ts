import type { DataCell, DataSection, DataTable } from "@/lib/data-tables";
import type { Entity, EntityRef, Galaxy, Islet, IsletZone, Localized } from "@/types/game-data";

type Row = Record<string, DataCell>;

const ENCOUNTER_PREFIX = /^[^:：·・–-]{1,20}?\s*(?::|：|·|・|–|\s-)\s*/u;

export function withoutEncounterPrefix(name: string): string {
  const rest = name.replace(ENCOUNTER_PREFIX, "");
  return rest === name || !rest ? name : rest.charAt(0).toLocaleUpperCase() + rest.slice(1);
}

function plainName(name: string | undefined): string {
  return withoutEncounterPrefix((name ?? "").trim()).toLowerCase();
}

export function isletKey(name: string | undefined): string {
  return plainName(name);
}

export function rowIsletName(row: Row): string | undefined {
  const cell = row.islet;
  return typeof cell === "object" && cell !== null && !Array.isArray(cell) ? cell.eng : undefined;
}

export function isletPage(
  islets: readonly Entity[],
  englishName: string | undefined,
): Islet | undefined {
  const wanted = plainName(englishName);
  if (!wanted) return undefined;
  return islets.find(
    (islet): islet is Islet => islet.kind === "islet" && plainName(islet.name.eng) === wanted,
  );
}

export function isletsWithoutRow(islets: readonly Entity[], rows: readonly Row[]): Entity[] {
  const named = new Set(rows.map((row) => isletPage(islets, rowIsletName(row))?.id));
  return islets.filter((islet) => !named.has(islet.id));
}

export function rowsWithoutPage(rows: readonly Row[], islets: readonly Entity[]): Row[] {
  return rows.filter((row) => !isletPage(islets, rowIsletName(row)));
}

export function zoneSection(
  table: DataTable | null,
  zone: IsletZone | undefined,
): DataSection | undefined {
  return zone ? table?.sections.find((section) => section.id === zone.section) : undefined;
}

export function zoneCell(
  section: DataSection | undefined,
  englishName: string | undefined,
): Localized | undefined {
  const wanted = plainName(englishName);
  const row = wanted
    ? section?.rows.find((each) => plainName(rowIsletName(each)) === wanted)
    : undefined;
  const cell = row?.zone;
  return typeof cell === "object" && cell !== null && !Array.isArray(cell) && cell.eng
    ? cell
    : undefined;
}

export function zoneRow(section: DataSection | undefined, englishName: string | undefined): Row | undefined {
  const wanted = plainName(englishName);
  return wanted ? section?.rows.find((each) => plainName(rowIsletName(each)) === wanted) : undefined;
}

const GALAXY_NAMES = { Hexia: "hexia", Taffeh: "taffeh" } as const;

export function homeZone(table: DataTable | null, islet: Pick<Islet, "zone" | "name">): DataSection | undefined {
  const own = zoneSection(table, islet.zone);
  const named = zoneCell(own, islet.name.eng)?.eng;
  return named ? table?.sections.find((section) => section.title.eng === named) : own;
}

export function isletGalaxy(table: DataTable | null, islet: Pick<Islet, "zone" | "name" | "galaxy">): Galaxy | undefined {
  const cell = homeZone(table, islet)?.rows.find((row) => row.islet && row.galaxy)?.galaxy;
  const name = typeof cell === "object" && cell !== null && !Array.isArray(cell) ? cell.eng : undefined;
  return name && name in GALAXY_NAMES ? GALAXY_NAMES[name as keyof typeof GALAXY_NAMES] : islet.galaxy;
}

export function withRowRefs(own: readonly EntityRef[], cell: DataCell | undefined): EntityRef[] {
  const fromRow = (Array.isArray(cell) ? cell : []).flatMap((item) =>
    item.ref ? [{ id: item.ref, kind: item.ref.split(".")[0] as EntityRef["kind"] }] : [],
  );
  const kept = own.filter((ref) => !fromRow.some((each) => each.id === ref.id));
  return [...fromRow, ...kept];
}

export function withIsletRows(entities: readonly Entity[], table: DataTable | null): Entity[] {
  return entities.map((entity) => {
    if (entity.kind !== "islet") return entity;
    const row = zoneRow(zoneSection(table, entity.zone), entity.name.eng);
    const galaxy = isletGalaxy(table, entity);
    return row
      ? {
          ...entity,
          ...(galaxy ? { galaxy } : {}),
          creatures: withRowRefs(entity.creatures, row.creatures) as Islet["creatures"],
          specialties: withRowRefs(entity.specialties, row.specialties) as Islet["specialties"],
        }
      : entity;
  });
}

export function isletPictures(table: DataTable | null, artUrl: string): ReadonlyMap<string, string> {
  const pictures = new Map<string, string>();
  if (!artUrl) return pictures;
  for (const section of table?.sections ?? []) {
    for (const row of section.rows) {
      const name = plainName(rowIsletName(row));
      if (name && typeof row.id === "number") pictures.set(name, `${artUrl}/islet-${row.id}.webp`);
    }
  }
  return pictures;
}

export interface IsletZones {
  zones: { id: string; title: Localized }[];
  groupOf: (islet: Islet) => string;
  zoneOf: (islet: Islet) => Localized | undefined;
}

export function isletZones(table: DataTable | null): IsletZones | undefined {
  if (!table) return undefined;
  return {
    zones: table.sections.map(({ id, title }) => ({ id, title })),
    groupOf: (islet) => islet.zone?.section ?? "",
    zoneOf: (islet) => homeZone(table, islet)?.title,
  };
}
