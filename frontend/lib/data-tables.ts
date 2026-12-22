import { backendGet, backendGetShared, backendUrl } from "@/lib/backend";
import type { Locale, Localized } from "@/types/game-data";

export type ColumnType = "text" | "number" | "items";

export interface DataColumn {
  key: string;
  label: Localized;
  type: ColumnType;
}

export interface DataItem {
  name: Localized;
  qty?: number;
  ref?: string;
  itemId?: number;
}

export type DataCell = Localized | number | DataItem[] | string | null | undefined;

export interface DataSection {
  id: string;
  title: Localized;
  columns: DataColumn[];
  rows: Record<string, DataCell>[];
  rules?: unknown;
  ratesSource?: unknown;
  outcomes?: unknown;
}

export interface DataTable {
  title: Localized;
  intro?: Localized;
  sections: DataSection[];
  machine?: Locale[];
}

export interface DataTableSummary {
  key: string;
  title: Localized;
  intro: Localized;
  rows: number;
  updatedAt: string;
}

export interface DataMention {
  key: string;
  title: Localized;
  section: { id: string; title: Localized; columns: DataColumn[] };
  rows: Record<string, DataCell>[];
  intro?: Localized;
}

export async function getDataMentions(entityId: string): Promise<DataMention[]> {
  return (
    (await backendGet<DataMention[]>(`/api/datasets/mentions/${encodeURIComponent(entityId)}`)) ?? []
  );
}

export async function listDataTables(): Promise<DataTableSummary[]> {
  return (await backendGet<DataTableSummary[]>("/api/datasets")) ?? [];
}

export async function getDataTable(key: string): Promise<DataTable | null> {
  if (!/^[a-z0-9][a-z0-9-]{0,60}$/.test(key)) return null;
  const table = await backendGet<DataTable>(`/api/datasets/${key}`);
  return table && Array.isArray(table.sections) ? table : null;
}

export async function getModelIndex(): Promise<ReadonlySet<string>> {
  if (!backendUrl()) return new Set();
  try {
    const index = await backendGetShared<{ entities?: unknown }>("/api/datasets/model-index");
    const entities = Array.isArray(index?.entities) ? index.entities : [];
    return new Set(entities.filter((id): id is string => typeof id === "string"));
  } catch {
    return new Set();
  }
}

export const RETITLED_TABLES = ["farming"] as const;
export type RetitledTable = (typeof RETITLED_TABLES)[number];

export function isRetitled(key: string): key is RetitledTable {
  return (RETITLED_TABLES as readonly string[]).includes(key);
}
