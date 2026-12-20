"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Button, TextInput } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import type { ShownCell, ShownColumn } from "@/lib/data-view";

const CHUNK = 50;
const FILTER_FROM = 12;
const SAME_FROM = 3;

function cellText(cell: ShownCell): string {
  if (cell === null) return "";
  if (Array.isArray(cell)) return cell.map((item) => `${item.name}${item.qty ?? ""}`).join(" ");
  return String(cell);
}

function sameEverywhere(rows: ShownCell[][], at: number): boolean {
  const first = rows[0]?.[at] ?? null;
  if (first === null) return false;
  const text = cellText(first);
  return rows.every((row) => row[at] !== null && cellText(row[at]) === text);
}

function Cell({ cell, number }: { cell: ShownCell; number: Intl.NumberFormat }): ReactNode {
  if (cell === null) return <span className="text-muted">–</span>;
  if (typeof cell === "number") return number.format(cell);
  if (!Array.isArray(cell)) return cell;
  return (
    <ul className="flex flex-col gap-1">
      {cell.map((item, n) => (
        <li key={n} className="flex items-center gap-1.5">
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
            <Link href={item.href} className="link -my-2.5 py-2.5 sm:my-0 sm:py-0">
              {item.name}
            </Link>
          ) : (
            item.name
          )}
          {item.qty !== undefined && item.qty !== 1 && (
            <span className="text-muted tabular-nums">×{number.format(item.qty)}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

export function DataSectionTable({
  columns: allColumns,
  rows: allRows,
  lang,
  counted = true,
}: {
  columns: ShownColumn[];
  rows: ShownCell[][];
  lang: string;
  counted?: boolean;
}) {
  const t = useTranslations("data");
  const [query, setQuery] = useState("");
  const [count, setCount] = useState(CHUNK);
  const number = useMemo(() => new Intl.NumberFormat(lang), [lang]);
  const { columns, rows, same } = useMemo(() => {
    const labelled = allColumns.map((column) => {
      const currency = column.key === "duplicate" ? /\(([^)]+)\)\s*$/.exec(column.label)?.[1] : undefined;
      return currency ? { ...column, label: t("duplicateGives", { currency }) } : column;
    });
    const constant = labelled.map(
      (_, at) => at > 0 && allRows.length >= SAME_FROM && sameEverywhere(allRows, at),
    );
    return {
      columns: labelled.filter((_, at) => !constant[at]),
      rows: allRows.map((row) => row.filter((_, at) => !constant[at])),
      same: labelled.flatMap((column, at) => (constant[at] ? [{ column, cell: allRows[0][at] }] : [])),
    };
  }, [allColumns, allRows, t]);
  const haystack = useMemo(
    () => allRows.map((row) => row.map(cellText).join(" ").toLowerCase()),
    [allRows],
  );
  const needle = query.trim().toLowerCase();
  const matched = useMemo(
    () => (needle ? rows.filter((_, index) => haystack[index].includes(needle)) : rows),
    [rows, haystack, needle],
  );
  const shown = matched.slice(0, count);
  const numbers = columns.flatMap((column, at) => (at > 0 && column.type === "number" ? [at] : []));
  const notes = columns.flatMap((column, at) => (at > 0 && column.type === "text" ? [at] : []));
  const rest = columns.flatMap((_, at) => (at > 0 && !numbers.includes(at) && !notes.includes(at) ? [at] : []));
  const clear = () => {
    setQuery("");
    setCount(CHUNK);
  };

  return (
    <div className="flex flex-col gap-2.5">
      {allRows.length >= FILTER_FROM && (
        <div className="flex flex-wrap items-center gap-2.5">
          <TextInput
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setCount(CHUNK);
            }}
            placeholder={t("filter")}
            aria-label={t("filter")}
            className="max-w-72"
          />
          <span role="status" className="text-fine text-muted tabular-nums">
            {needle
              ? t("shownSome", { shown: matched.length, total: rows.length })
              : counted && t("shownAll", { total: rows.length })}
          </span>
        </div>
      )}
      {same.length > 0 && (
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-small">
          <span className="text-fine font-extrabold text-muted">{t("sameEveryRow")}</span>
          {same.map(({ column, cell }) => (
            <div key={column.key} className="inline-flex flex-wrap items-baseline gap-x-1.5">
              <span className="text-muted">{column.label}</span>
              <div className="font-bold">
                <Cell cell={cell} number={number} />
              </div>
            </div>
          ))}
        </div>
      )}
      {matched.length === 0 ? (
        <div className="flex flex-col items-start gap-2 rounded-ctl border-2 border-line bg-paper px-3 py-3">
          <p className="text-small text-muted">{t("noMatch")}</p>
          <Button variant="secondary" size="compact" onClick={clear}>
            {t("clearFilter")}
          </Button>
        </div>
      ) : (
        <>
          <ul className="rounded-ctl border-2 border-line bg-paper sm:hidden">
            {numbers.length === 1 && (
              <li
                aria-hidden
                className="flex items-end justify-between gap-3 rounded-t-[calc(var(--radius-ctl)-2px)] bg-panel px-3 py-1.5 text-fine leading-tight font-extrabold text-muted"
              >
                <span>{columns[0].label}</span>
                <span className="max-w-36 text-right">{columns[numbers[0]].label}</span>
              </li>
            )}
            {shown.map((row, index) => (
              <li
                key={index}
                className="flex items-start gap-3 border-t-2 border-dashed border-line px-3 py-2 first:border-t-0"
              >
                <div className="min-w-0 flex-1 text-small">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <div className="font-bold">
                      <Cell cell={row[0]} number={number} />
                    </div>
                    {notes.map(
                      (at) =>
                        row[at] !== null && (
                          <span key={columns[at].key} className="text-fine text-muted">
                            {cellText(row[at])}
                          </span>
                        ),
                    )}
                  </div>
                  {rest.map(
                    (at) =>
                      row[at] !== null && (
                        <div key={columns[at].key} className="mt-1 flex flex-wrap items-baseline gap-x-2 text-fine">
                          <span className="font-extrabold text-muted">{columns[at].label}</span>
                          <Cell cell={row[at]} number={number} />
                        </div>
                      ),
                  )}
                </div>
                {numbers.length > 0 && (
                  <dl className="flex shrink-0 flex-col items-end gap-0.5 text-right">
                    {numbers.map((at) => (
                      <div key={columns[at].key} className="flex flex-col items-end">
                        <dt
                          className={cn(
                            "max-w-28 text-micro leading-tight font-extrabold text-muted",
                            numbers.length === 1 && "sr-only",
                          )}
                        >
                          {columns[at].label}
                        </dt>
                        <dd className="font-display text-base font-extrabold tabular-nums">
                          <Cell cell={row[at]} number={number} />
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
              </li>
            ))}
          </ul>
          <div className="rounded-ctl border-2 border-line bg-paper max-sm:hidden sm:overflow-x-auto">
            <table
              className={cn(
                "w-full border-collapse text-small sm:min-w-[32rem]",
                columns.length > 2 && "table-fixed",
              )}
            >
              {columns.length > 2 && (
                <colgroup>
                  {columns.map((column, at) => (
                    <col
                      key={column.key}
                      className={at === 0 ? "w-[42%]" : column.type === "number" ? "w-[11rem]" : undefined}
                    />
                  ))}
                </colgroup>
              )}
              <thead>
                <tr className="bg-panel text-left">
                  {columns.map((column) => (
                    <th
                      key={column.key}
                      scope="col"
                      className={cn(
                        "px-3 py-2 align-bottom font-display leading-tight font-extrabold",
                        column.type === "number" && "text-right",
                      )}
                    >
                      {column.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((row, index) => (
                  <tr key={index} className="border-t-2 border-dashed border-line align-top">
                    {row.map((cell, at) => (
                      <td
                        key={columns[at].key}
                        className={cn(
                          "px-3 py-2 break-words",
                          columns[at].type === "number" && "text-right tabular-nums",
                          at === 0 && "font-bold",
                        )}
                      >
                        <Cell cell={cell} number={number} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {matched.length > count && (
        <div className="flex justify-center">
          <Button variant="secondary" onClick={() => setCount(count + CHUNK * 4)}>
            {t("showMore", { count: matched.length - count })}
          </Button>
        </div>
      )}
    </div>
  );
}
