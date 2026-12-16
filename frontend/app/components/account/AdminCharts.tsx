"use client";

import type { ReactNode } from "react";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { cn } from "@/lib/cn";

export const SERIES = [
  "var(--starsea-bright)",
  "var(--neighbors-bright)",
  "var(--gallery-bright)",
  "var(--recipes-bright)",
  "var(--furniture-bright)",
  "var(--clothing-bright)",
  "var(--currencies-bright)",
  "var(--items-bright)",
] as const;

const MAIN = SERIES[0];
const PART = SERIES[4];
const COLUMN_HEIGHT = "h-36";
const LABELS_SHOWN = 7;

export function AdminGrid({ children }: { children: ReactNode }) {
  return <div className="grid gap-4 lg:grid-cols-2">{children}</div>;
}

export function ChartPanel({
  title,
  note,
  wide = false,
  children,
}: {
  title: string;
  note?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        "flex min-w-0 flex-col gap-3 rounded-tile bg-panel p-4",
        wide && "lg:col-span-2",
      )}
    >
      <div>
        <h3>{title}</h3>
        {note && <p className="mt-0.5 text-fine text-muted">{note}</p>}
      </div>
      {children}
    </section>
  );
}

export function Figures({
  items,
}: {
  items: readonly (readonly [string, ReactNode])[];
}) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-tile bg-panel p-4 sm:grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))]">
      {items.map(([label, value]) => (
        <div
          key={label}
          className="flex min-w-0 flex-col-reverse justify-end gap-1"
        >
          <dt className="text-fine leading-snug text-muted">{label}</dt>
          <dd className="font-display text-[1.5rem] leading-none font-extrabold tabular-nums">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export interface Column {
  key: string;
  label: string;
  value: number;
  part?: number;
}

export function ColumnChart({
  columns,
  summary,
  valueLabel,
  partLabel,
  empty,
}: {
  columns: readonly Column[];
  summary: string;
  valueLabel: string;
  partLabel?: string;
  empty: string;
}) {
  const format = useSiteFormatter();
  if (columns.length === 0 || columns.every((column) => column.value === 0)) {
    return <p className="text-small text-muted">{empty}</p>;
  }
  const top = Math.max(...columns.map((column) => column.value));
  const every = Math.max(1, Math.ceil(columns.length / LABELS_SHOWN));
  const last = columns.length - 1;
  const labelled = (at: number) =>
    at % every === 0 || (at === last && last % every >= Math.ceil(every / 2));
  return (
    <figure className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3 text-fine text-muted tabular-nums">
        <span>{format.number(top)}</span>
        {partLabel && (
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Swatch color={MAIN} label={valueLabel} />
            <Swatch color={PART} label={partLabel} />
          </span>
        )}
      </div>
      <div
        className={cn(
          "flex items-end gap-[3px] border-b-2 border-line-strong",
          COLUMN_HEIGHT,
        )}
        role="img"
        aria-label={summary}
      >
        {columns.map((column) => {
          const height = top > 0 ? (column.value / top) * 100 : 0;
          const part =
            column.part && column.value > 0
              ? (column.part / column.value) * 100
              : 0;
          const tip = [
            `${column.label}: ${format.number(column.value)}`,
            ...(partLabel && column.part !== undefined
              ? [`${partLabel} ${format.number(column.part)}`]
              : []),
          ].join(" · ");
          return (
            <div
              key={column.key}
              className="group relative flex h-full min-w-0 flex-1 items-end"
              title={tip}
            >
              <div
                className="mx-auto flex w-full max-w-10 flex-col justify-end overflow-hidden rounded-t-[4px] transition-[filter] duration-150 group-hover:brightness-110"
                style={{
                  height: `${Math.max(height, column.value > 0 ? 2 : 0)}%`,
                  background: MAIN,
                }}
              >
                {part > 0 && (
                  <div style={{ height: `${part}%`, background: PART }} />
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex gap-[3px] text-fine text-muted" aria-hidden>
        {columns.map((column, at) => (
          <span
            key={column.key}
            className="min-w-0 flex-1 overflow-visible text-center whitespace-nowrap"
          >
            {labelled(at) ? column.label : ""}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>{summary}</caption>
        <tbody>
          {columns.map((column) => (
            <tr key={column.key}>
              <th scope="row">{column.label}</th>
              <td>{format.number(column.value)}</td>
              {partLabel && <td>{format.number(column.part ?? 0)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

const DAY_MS = 86_400_000;

export function dayColumns(
  rows: readonly { date: string; value: number; part?: number }[],
  label: (date: string) => string,
): Column[] {
  if (rows.length === 0) return [];
  const byDate = new Map(rows.map((row) => [row.date, row]));
  const times = rows.map((row) => Date.parse(`${row.date}T00:00:00Z`));
  const first = Math.min(...times);
  const last = Math.max(...times);
  const columns: Column[] = [];
  for (let at = first; at <= last; at += DAY_MS) {
    const date = new Date(at).toISOString().slice(0, 10);
    const row = byDate.get(date);
    columns.push({
      key: date,
      label: label(date),
      value: row?.value ?? 0,
      ...(row?.part !== undefined ||
      rows.some((each) => each.part !== undefined)
        ? { part: row?.part ?? 0 }
        : {}),
    });
  }
  return columns;
}

export interface Rank {
  key: string;
  label: ReactNode;
  value: number;
  detail?: string;
}

export function RankChart({
  rows,
  empty,
  limit = 10,
}: {
  rows: readonly Rank[];
  empty: string;
  limit?: number;
}) {
  const format = useSiteFormatter();
  if (rows.length === 0)
    return <p className="text-small text-muted">{empty}</p>;
  const shown = rows.slice(0, limit);
  const top = Math.max(...shown.map((row) => row.value), 1);
  return (
    <ol className="flex flex-col gap-2">
      {shown.map((row) => (
        <li
          key={row.key}
          className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-small"
        >
          <span className="min-w-0 truncate font-bold">{row.label}</span>
          <span className="font-extrabold tabular-nums">
            {format.number(row.value)}
          </span>
          <span className="col-span-2 flex items-center gap-2">
            <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-panel-edge">
              <span
                className="block h-full rounded-full"
                style={{
                  width: `${(row.value / top) * 100}%`,
                  background: MAIN,
                }}
              />
            </span>
            {row.detail && (
              <span className="text-fine whitespace-nowrap text-muted tabular-nums">
                {row.detail}
              </span>
            )}
          </span>
        </li>
      ))}
    </ol>
  );
}

export interface Share {
  key: string;
  label: string;
  value: number;
}

export function ShareChart({
  parts,
  summary,
  empty,
}: {
  parts: readonly Share[];
  summary: string;
  empty: string;
}) {
  const format = useSiteFormatter();
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  if (total === 0) return <p className="text-small text-muted">{empty}</p>;
  const percent = (value: number) =>
    format.number(value / total, {
      style: "percent",
      maximumFractionDigits: 0,
    });
  return (
    <figure className="flex flex-col gap-3">
      <div
        className="flex h-4 overflow-hidden rounded-full bg-panel-edge"
        role="img"
        aria-label={summary}
      >
        {parts.map((part, at) =>
          part.value > 0 ? (
            <span
              key={part.key}
              className="h-full border-r-2 border-panel last:border-r-0"
              style={{
                width: `${(part.value / total) * 100}%`,
                background: SERIES[at % SERIES.length],
              }}
              title={`${part.label}: ${format.number(part.value)} (${percent(part.value)})`}
            />
          ) : null,
        )}
      </div>
      <ul className="grid grid-cols-1 gap-x-4 gap-y-1.5 text-small sm:grid-cols-2">
        {parts.map((part, at) => (
          <li
            key={part.key}
            className="flex items-center justify-between gap-3"
          >
            <Swatch color={SERIES[at % SERIES.length]} label={part.label} />
            <span className="tabular-nums">
              <b className="font-extrabold">{format.number(part.value)}</b>{" "}
              <span className="text-muted">{percent(part.value)}</span>
            </span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

function Swatch({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <span
        className="size-2.5 flex-none rounded-full"
        style={{ background: color }}
        aria-hidden
      />
      <span className="truncate">{label}</span>
    </span>
  );
}
