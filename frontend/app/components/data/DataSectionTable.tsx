"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Button, TextInput } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import type { ShownCell, ShownColumn } from "@/lib/data-view";

const CHUNK = 50;
const FILTER_FROM = 12;

function cellText(cell: ShownCell): string {
  if (cell === null) return "";
  if (Array.isArray(cell)) return cell.map((item) => item.name).join(" ");
  return String(cell);
}

export function DataSectionTable({
  columns,
  rows,
  lang,
}: {
  columns: ShownColumn[];
  rows: ShownCell[][];
  lang: string;
}) {
  const t = useTranslations("data");
  const [query, setQuery] = useState("");
  const [count, setCount] = useState(CHUNK);
  const number = useMemo(() => new Intl.NumberFormat(lang), [lang]);
  const haystack = useMemo(
    () => rows.map((row) => row.map(cellText).join(" ").toLowerCase()),
    [rows],
  );
  const needle = query.trim().toLowerCase();
  const matched = useMemo(
    () => (needle ? rows.filter((_, index) => haystack[index].includes(needle)) : rows),
    [rows, haystack, needle],
  );
  const shown = matched.slice(0, count);

  return (
    <div className="flex flex-col gap-2.5">
      {rows.length >= FILTER_FROM && (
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
              : t("shownAll", { total: rows.length })}
          </span>
        </div>
      )}
      <div className="rounded-ctl border-2 border-line bg-paper sm:overflow-x-auto">
        <table className="w-full border-collapse text-small max-sm:block sm:min-w-[32rem]">
          <thead className="max-sm:sr-only">
            <tr className="bg-panel text-left">
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  className={`px-3 py-2 font-display font-extrabold whitespace-nowrap ${column.type === "number" ? "text-right" : ""}`}
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="max-sm:block">
            {shown.map((row, index) => (
              <tr
                key={index}
                className="border-t-2 border-dashed border-line align-top max-sm:block max-sm:px-3 max-sm:py-2.5 max-sm:first:border-t-0"
              >
                {row.map((cell, at) => (
                  <td
                    key={columns[at].key}
                    data-label={columns[at].label}
                    className={`px-3 py-2 max-sm:px-0 max-sm:py-1 ${columns[at].type === "number" ? "tabular-nums sm:text-right" : ""} ${
                      at === 0
                        ? "font-bold max-sm:block max-sm:text-base"
                        : cell === null
                          ? "max-sm:hidden"
                          : "max-sm:grid max-sm:grid-cols-[6.5rem_minmax(0,1fr)] max-sm:gap-x-3 max-sm:before:text-fine max-sm:before:font-extrabold max-sm:before:text-muted max-sm:before:content-[attr(data-label)]"
                    }`}
                  >
                    {cell === null ? (
                      <span className="text-muted">–</span>
                    ) : typeof cell === "number" ? (
                      number.format(cell)
                    ) : Array.isArray(cell) ? (
                      <ul className="flex flex-col gap-1">
                        {cell.map((item, n) => (
                          <li key={n} className="flex items-center gap-1.5">
                            {item.icon && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={item.icon}
                                alt=""
                                loading="lazy"
                                decoding="async"
                                className="size-6 flex-none object-contain"
                              />
                            )}
                            {item.href ? (
                              <Link href={item.href} className="link">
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
                    ) : (
                      cell
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {matched.length === 0 && <p className="text-small text-muted">{t("noMatch")}</p>}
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
