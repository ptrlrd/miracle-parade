import { getTranslations } from "next-intl/server";
import { hasRecordedSize, INITIAL_BARS, readSizeRows, sizeScale } from "@/lib/creature-sizes";
import { SizeBarList } from "./SizeBarList";
import type { DataVisualProps } from "./types";

export async function CreatureSizeBars({ section, locale, lookup }: DataVisualProps) {
  const t = await getTranslations("creatureSizes");

  const rows = readSizeRows(section.rows, locale, (ref) => lookup(ref)?.icon ?? null);
  if (rows.length === 0) return null;

  const scale = sizeScale(rows);

  return (
    <div className="flex flex-col gap-2.5">
      {hasRecordedSize(rows) && <p className="text-fine text-muted">{t("scale", { max: scale })}</p>}
      <SizeBarList
        scale={scale}
        initial={INITIAL_BARS}
        missingLabel={t("missing")}
        rows={rows.map((row) => ({
          row,
          rangeLabel: row.range ? t("range", { min: row.range.min, max: row.range.max }) : "",
        }))}
      />
    </div>
  );
}
