import { rowRefs } from "@/lib/data-view";
import type { DataCell, DataTable } from "@/lib/data-tables";

export function tableRows(tables: readonly (DataTable | null)[]): Record<string, DataCell>[] {
  return tables.flatMap((table) => table?.sections.flatMap((section) => section.rows) ?? []);
}

export function onlyPublic<T extends Pick<DataTable, "sections">>(table: T, isPublic: (id: string) => boolean): T {
  return {
    ...table,
    sections: table.sections.map((section) => ({
      ...section,
      rows: section.rows.filter((row) => rowRefs([row]).every(isPublic)),
    })),
  };
}
