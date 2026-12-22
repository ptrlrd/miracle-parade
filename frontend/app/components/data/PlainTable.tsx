import { StackedTable } from "@/app/components/data/StackedTable";
import type { ShownCell, ShownColumn } from "@/lib/data-view";
import { LONG_ROWS_OVER } from "@/lib/long-rows";

export function PlainTable({
  columns,
  rows,
  lang,
}: {
  columns: ShownColumn[];
  rows: ShownCell[][];
  lang: string;
}) {
  return <StackedTable columns={columns} rows={rows} lang={lang} collapse={rows.length < LONG_ROWS_OVER} />;
}
