import { getTranslations } from "next-intl/server";
import { englishName } from "@/lib/color-matrix";
import type { DataCell, DataItem } from "@/lib/data-tables";
import { localize } from "@/lib/localize";
import type { Localized } from "@/types/game-data";
import type { DataVisualProps } from "./types";

interface Flower {
  key: string;
  label: string;
  icon: string | null;
}

interface Pairing {
  key: string;
  a: Flower;
  b: Flower;
  result: Flower;
}

function nameOf(cell: DataCell | undefined): Localized {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell) ? cell : {};
}

function itemsOf(cell: DataCell | undefined): DataItem[] {
  return Array.isArray(cell) ? cell : [];
}

function Name({ flower, strong = false }: { flower: Flower; strong?: boolean }) {
  return (
    <span className={`flex min-w-0 items-center gap-2 ${strong ? "font-extrabold" : "font-bold"}`}>
      {flower.icon ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={flower.icon} alt="" width={28} height={28} loading="lazy" decoding="async" className="size-7 flex-none object-contain" />
      ) : null}
      <span className="break-words">{flower.label}</span>
    </span>
  );
}

export async function FlowerBreedingList({ table, section, locale, lookup }: DataVisualProps) {
  const t = await getTranslations("flowerBreeding");

  const flowerOf = (cell: DataCell | undefined): Flower => {
    const item = itemsOf(cell)[0];
    const names = nameOf(item?.name);
    const icon = item?.ref ? lookup(item.ref)?.icon ?? null : null;
    return { key: englishName(names), label: localize(names, locale), icon };
  };

  const groups = new Map<string, { label: string; rows: Pairing[] }>();
  for (const row of section.rows) {
    const species = nameOf(row.species);
    const key = englishName(species);
    if (!key) continue;
    const group = groups.get(key) ?? { label: localize(species, locale), rows: [] };
    group.rows.push({
      key: `${flowerOf(row.parentA).key}|${flowerOf(row.parentB).key}`,
      a: flowerOf(row.parentA),
      b: flowerOf(row.parentB),
      result: flowerOf(row.result),
    });
    groups.set(key, group);
  }

  return (
    <div className="flex flex-col gap-7">
      {[...groups].map(([species, group]) => (
        <section key={species} aria-labelledby={`breed-${species.replace(/\W+/g, "-")}`} className="flex flex-col gap-2">
          <h3 id={`breed-${species.replace(/\W+/g, "-")}`} className="flex items-baseline gap-2 font-display text-headline font-extrabold">
            {group.label}
            <span className="text-small text-muted tabular-nums">{group.rows.length}</span>
          </h3>
          <ul className="divide-y-2 divide-dashed divide-line rounded-ctl border-2 border-line bg-paper px-3 sm:px-4">
            {group.rows.map((row) => (
              <li key={row.key} className="flex flex-col gap-1.5 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3">
                <span className="sr-only">{t("sentence", { first: row.a.label, second: row.b.label, result: row.result.label })}</span>
                <span aria-hidden className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-small">
                  <Name flower={row.a} />
                  <span className="flex items-center gap-2">
                    <span className="text-muted">+</span>
                    <Name flower={row.b} />
                  </span>
                </span>
                <span aria-hidden className="flex items-center gap-2 text-small">
                  <span className="text-muted">=</span>
                  <Name flower={row.result} strong />
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
