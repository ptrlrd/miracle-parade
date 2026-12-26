import { Link } from "@/i18n/navigation";
import { Hyphenated } from "@/app/components/ui/Hyphenated";
import { TableFrame } from "@/app/components/ui/TableFrame";
import { COLLAPSED_ROWS, COLLAPSE_OVER_ROWS, STACK_MIN_COLUMNS } from "@/lib/table-labels";
import { cn } from "@/lib/cn";
import type { ShownCell, ShownColumn, ShownItem } from "@/lib/data-view";

const BREAKS = "min-w-0 hyphens-auto [overflow-wrap:anywhere]";

function Items({ list, number, everyAmount }: { list: ShownItem[]; number: Intl.NumberFormat; everyAmount: boolean }) {
  const name = (item: ShownItem) => (everyAmount ? <Hyphenated>{item.name}</Hyphenated> : item.name);
  return (
    <ul className="inline-flex flex-wrap items-center gap-x-3 gap-y-1 align-top">
      {list.map((item, at) => (
        <li key={at} className="flex items-center gap-1.5">
          {item.icon && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={item.icon}
              alt=""
              width={24}
              height={24}
              loading="lazy"
              decoding="async"
              className="size-6 flex-none object-contain"
            />
          )}
          {item.href ? (
            <Link href={item.href} className={cn("link", everyAmount && BREAKS)}>
              {name(item)}
            </Link>
          ) : (
            <span className={everyAmount ? BREAKS : undefined}>{name(item)}</span>
          )}
          {item.qty !== undefined && (everyAmount || item.qty !== 1) && (
            <span className="text-muted tabular-nums">×{number.format(item.qty)}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

function Cell({ cell, number, everyAmount }: { cell: ShownCell; number: Intl.NumberFormat; everyAmount: boolean }) {
  if (cell === null) return null;
  if (typeof cell === "number") return <>{number.format(cell)}</>;
  if (Array.isArray(cell)) return <Items list={cell} number={number} everyAmount={everyAmount} />;
  return <>{cell}</>;
}

export function StackedTable({
  columns: allColumns,
  rows: allRows,
  lang,
  collapse = true,
  compact = false,
  everyAmount = false,
}: {
  columns: ShownColumn[];
  rows: ShownCell[][];
  lang: string;
  collapse?: boolean;
  compact?: boolean;
  everyAmount?: boolean;
}) {
  const kept = allColumns.flatMap((_, at) => (at === 0 || allRows.some((row) => row[at] !== null) ? [at] : []));
  const columns = kept.map((at) => allColumns[at]);
  const rows = allRows.map((row) => kept.map((at) => row[at]));
  const number = new Intl.NumberFormat(lang);
  const stack = columns.length >= STACK_MIN_COLUMNS;
  const collapsible = collapse && rows.length > COLLAPSE_OVER_ROWS;
  return (
    <TableFrame rows={rows.length} stack={stack} collapse={collapse} compact={compact}>
      <thead>
        <tr>
          {columns.map((column) => (
            <th key={column.key} scope="col" {...(column.type === "number" ? { "data-num": "" } : {})}>
              {column.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr key={index} {...(collapsible && index >= COLLAPSED_ROWS ? { "data-extra": "" } : {})}>
            {row.map((cell, at) => {
              const attributes = {
                ...(cell !== null ? { "data-label": columns[at].label } : {}),
                ...(columns[at].type === "number" ? { "data-num": "" } : {}),
              };
              return at === 0 ? (
                <th key={at} scope="row" {...attributes}>
                  {columns[at].type === "number" && <span className="sm:hidden">{columns[at].label} </span>}
                  <Cell cell={cell} number={number} everyAmount={everyAmount} />
                </th>
              ) : (
                <td key={at} {...attributes}>
                  <Cell cell={cell} number={number} everyAmount={everyAmount} />
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </TableFrame>
  );
}
