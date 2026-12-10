import type { DataCell, DataSection, DataTable } from "@/lib/data-tables";
import type { Entity, Islet, IsletZone, Localized } from "@/types/game-data";

type Row = Record<string, DataCell>;

function plainName(name: string | undefined): string {
  return (name ?? "").trim().toLowerCase();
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
