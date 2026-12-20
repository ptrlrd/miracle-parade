import { getTranslations } from "next-intl/server";
import { englishName } from "@/lib/color-matrix";
import type { DataCell, DataItem } from "@/lib/data-tables";
import { localize } from "@/lib/localize";
import type { Localized } from "@/types/game-data";
import type { DataVisualProps } from "./types";

interface SizeRow {
  key: string;
  label: string;
  icon: string | null;
  min: number;
  max: number;
}

function nameOf(cell: DataCell | undefined): Localized {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell) ? cell : {};
}

function itemsOf(cell: DataCell | undefined): DataItem[] {
  return Array.isArray(cell) ? cell : [];
}

function numberOf(cell: DataCell | undefined): number | null {
  return typeof cell === "number" && Number.isFinite(cell) ? cell : null;
}

function percent(value: number, scale: number): string {
  return `${((value / scale) * 100).toFixed(3)}%`;
}

export async function CreatureSizeBars({ section, locale, lookup }: DataVisualProps) {
  const t = await getTranslations("creatureSizes");

  const rows: SizeRow[] = [];
  for (const row of section.rows) {
    const min = numberOf(row.min);
    const max = numberOf(row.max);
    const item = itemsOf(row.creature)[0];
    if (min === null || max === null || !item) continue;
    const names = nameOf(item.name);
    rows.push({
      key: englishName(names) || item.ref || "",
      label: localize(names, locale),
      icon: item.ref ? lookup(item.ref)?.icon ?? null : null,
      min,
      max,
    });
  }

  const scale = Math.max(1, ...rows.map((row) => row.max));

  return (
    <div className="flex flex-col gap-2.5">
      <p className="text-fine text-muted">{t("scale", { max: scale })}</p>
      <ul className="divide-y-2 divide-dashed divide-line rounded-ctl border-2 border-line bg-paper px-3 sm:px-4">
        {rows.map((row) => (
          <li
            key={row.key}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 py-2.5 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_auto]"
          >
            <span className="col-start-1 row-start-1 flex min-w-0 items-center gap-2 text-small font-bold">
              {row.icon ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={row.icon} alt="" width={28} height={28} loading="lazy" decoding="async" className="size-7 flex-none object-contain" />
              ) : null}
              <span className="break-words">{row.label}</span>
            </span>
            <span role="img" aria-label={t("range", { min: row.min, max: row.max })} className="relative col-span-2 row-start-2 block h-3 rounded-full bg-panel sm:col-span-1 sm:col-start-2 sm:row-start-1">
              <span
                aria-hidden
                className="absolute inset-y-0 rounded-full bg-size-range"
                style={{ left: percent(row.min, scale), width: percent(row.max - row.min, scale) }}
              />
            </span>
            <span className="col-start-2 row-start-1 text-end text-small font-extrabold tabular-nums sm:col-start-3" aria-hidden>
              {row.min}–{row.max}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
