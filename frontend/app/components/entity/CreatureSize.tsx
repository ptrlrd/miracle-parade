import { getFormatter, getTranslations } from "next-intl/server";
import { SizeBar } from "@/app/components/data/visuals/SizeBar";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { readSizeRows, sizeBand, sizeRank, sizeScale } from "@/lib/creature-sizes";
import { getDataTable, type DataMention } from "@/lib/data-tables";
import { GALLERY_RULE_ANCHORS } from "@/lib/gallery-rules";
import { localize } from "@/lib/localize";

const SIZE_TABLE = "creature-sizes";

const SIZE_CHART_HREF = `/gallery#${GALLERY_RULE_ANCHORS.sizes}`;

export async function CreatureSize({
  entityId,
  mention,
  locale,
  entityName,
}: {
  entityId: string;
  mention: DataMention | undefined;
  locale: Locale;
  entityName?: string;
}) {
  if (!mention) return null;
  const table = await getDataTable(SIZE_TABLE).catch(() => null);
  const section = table?.sections.find((candidate) => candidate.id === mention.section.id);
  if (!section || !Array.isArray(section.rows)) return null;

  const rows = readSizeRows(section.rows, locale, () => null, (name) =>
    entityName && name.toLowerCase() === entityName.trim().toLowerCase() ? entityId : null,
  );
  const own = rows.find((row) => row.ref === entityId);
  if (!own?.range) return null;

  const [t, tCatch, format] = await Promise.all([
    getTranslations("creatureSizes"),
    getTranslations("catchRecords"),
    getFormatter(),
  ]);
  const rank = sizeRank(rows, entityId);
  const band = sizeBand(rows, entityId);
  const group = localize(section.title, locale);

  return (
    <section aria-labelledby="creature-size-title" className="mt-4 max-w-measure">
      <h2 id="creature-size-title" className="sr-only">
        {t("title")}
      </h2>
      <ul className="rounded-ctl border-2 border-line bg-paper px-3 sm:px-4">
        <SizeBar
          row={{ ...own, icon: null }}
          scale={sizeScale(rows)}
          rangeLabel={t("range", { min: own.range.min, max: own.range.max })}
          missingLabel={t("missing")}
          label={t("compared", { kind: section.id, group })}
          rangeText={tCatch("cm", { size: `${format.number(own.range.min)}–${format.number(own.range.max)}` })}
        />
      </ul>
      <p className="mt-2 text-small text-muted">
        {rank && band && <>{t(`rank.${band}`, { kind: section.id, rank: rank.rank, count: rank.count, group })} </>}
        <Link href={SIZE_CHART_HREF} className="link font-bold">
          {t("chartLink")}
        </Link>
      </p>
    </section>
  );
}
