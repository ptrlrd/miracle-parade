import { getTranslations } from "next-intl/server";
import { cn } from "@/lib/cn";
import { englishName, indexPairs, pairKey, uniqueKeys } from "@/lib/color-matrix";
import type { DataCell, DataItem } from "@/lib/data-tables";
import { localize } from "@/lib/localize";
import type { Localized } from "@/types/game-data";
import type { DataVisualProps } from "./types";

const SWATCH: Partial<Record<string, string>> = {
  White: "bg-dye-white",
  Red: "bg-dye-red",
  Pink: "bg-dye-pink",
  Purple: "bg-dye-purple",
  Blue: "bg-dye-blue",
  Teal: "bg-dye-teal",
  Green: "bg-dye-green",
  Yellow: "bg-dye-yellow",
  Orange: "bg-dye-orange",
  Black: "bg-dye-black",
};

const FLOWERS = "flowers";

function nameOf(cell: DataCell | undefined): Localized {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell) ? cell : {};
}

function itemsOf(cell: DataCell | undefined): DataItem[] {
  return Array.isArray(cell) ? cell : [];
}

export async function HairDyeGrid({ table, section, locale, lookup }: DataVisualProps) {
  const t = await getTranslations("hairDye");
  const flowers = table.sections.find((candidate) => candidate.id === FLOWERS)?.rows ?? [];

  const labels = new Map<string, string>();
  const icons = new Map<string, string>();
  for (const row of flowers) {
    const key = englishName(nameOf(row.countsAs));
    if (!key) continue;
    if (!labels.has(key)) labels.set(key, localize(nameOf(row.countsAs), locale));
    if (!icons.has(key)) {
      const icon = itemsOf(row.colour)
        .map((item) => (item.ref ? lookup(item.ref)?.icon : undefined))
        .find((url): url is string => Boolean(url));
      if (icon) icons.set(key, icon);
    }
  }

  const pairs = section.rows.map((row) => {
    const a = nameOf(row.flowerA);
    const b = nameOf(row.flowerB);
    const dye = nameOf(row.dye);
    return {
      a: englishName(a),
      b: englishName(b),
      labelA: localize(a, locale),
      labelB: localize(b, locale),
      value: { key: englishName(dye), label: localize(dye, locale) },
    };
  });
  for (const pair of pairs) {
    if (!labels.has(pair.a)) labels.set(pair.a, pair.labelA);
    if (!labels.has(pair.b)) labels.set(pair.b, pair.labelB);
  }

  const order = flowers.map((row) => englishName(nameOf(row.countsAs)));
  const rank = (key: string) => {
    const at = order.indexOf(key);
    return at < 0 ? order.length : at;
  };
  const colors = uniqueKeys(pairs.flatMap((pair) => [pair.a, pair.b]))
    .map((key, at) => ({ key, at, rank: rank(key) }))
    .sort((x, y) => x.rank - y.rank || x.at - y.at)
    .map(({ key }) => key);
  const results = indexPairs(pairs.map(({ a, b, value }) => ({ a, b, value })));

  const swatch = (key: string, size: string) => (
    <span
      aria-hidden
      className={cn(size, "flex-none rounded-full border-2 border-line-strong", SWATCH[key] ?? "bg-line")}
    />
  );

  const identity = (key: string) => (
    <span className="flex min-w-0 flex-col items-center gap-1.5 text-center">
      {icons.has(key) ? (
        <span className="flex size-10 items-center justify-center rounded-full border-2 border-line bg-chip">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={icons.get(key)} alt="" width={32} height={32} loading="lazy" decoding="async" className="size-8 object-contain" />
        </span>
      ) : (
        swatch(key, "size-10")
      )}
      <span className="font-display text-fine leading-tight font-extrabold break-words">{labels.get(key) ?? key}</span>
    </span>
  );

  return (
    <div className="flex flex-col gap-2">
      <p className="text-fine text-muted sm:hidden">{t("scrollHint")}</p>
      <div
        role="region"
        aria-label={t("region")}
        tabIndex={0}
        className="relative overflow-x-auto rounded-ctl border-2 border-line bg-paper"
      >
        <table className="w-full min-w-[68rem] border-collapse text-small">
          <caption className="sr-only">{t("caption")}</caption>
          <thead>
            <tr className="bg-panel">
              <th
                scope="col"
                className="sticky left-0 z-[1] min-w-24 border-e-2 border-line bg-panel p-2 text-start"
              >
                <span className="sr-only">{t("corner")}</span>
              </th>
              {colors.map((key) => (
                <th key={key} scope="col" className="min-w-24 p-2 align-bottom">
                  {identity(key)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {colors.map((rowKey, rowAt) => (
              <tr key={rowKey} className="border-t-2 border-dashed border-line">
                <th
                  scope="row"
                  className="sticky left-0 z-[1] min-w-24 border-e-2 border-line bg-panel p-2 text-start align-middle"
                >
                  {identity(rowKey)}
                </th>
                {colors.map((colKey, colAt) => {
                  if (rowAt === colAt) {
                    return (
                      <td key={colKey} className="p-2">
                        <span className="sr-only">{t("same")}</span>
                      </td>
                    );
                  }
                  const result = results.get(pairKey(rowKey, colKey));
                  if (!result) {
                    return (
                      <td key={colKey} className="p-2">
                        <span className="sr-only">{t("none")}</span>
                      </td>
                    );
                  }
                  return (
                    <td key={colKey} className="p-2 align-middle">
                      <span className="flex items-center gap-2">
                        {swatch(result.key, "size-5")}
                        <span className="font-bold break-words">{result.label}</span>
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
