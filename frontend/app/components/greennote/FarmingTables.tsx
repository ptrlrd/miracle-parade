import type { ReactNode } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { PlainTable } from "@/app/components/data/PlainTable";
import { LeafHeading, LongRows } from "@/app/components/ui";
import { LONG_ROWS_OVER } from "@/lib/long-rows";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { listEntities } from "@/lib/api";
import type { DataColumn, DataSection, DataTable } from "@/lib/data-tables";
import { shownTable } from "@/lib/data-view";
import { withNamedRefs } from "@/lib/gallery-rules";
import { localize } from "@/lib/localize";
import { loadedOrNone } from "@/lib/systems";
import { YIELD_SECTION, yieldGap } from "@/lib/yield-steps";
import type { Entity } from "@/types/game-data";

const RULE_SECTIONS = [
  "grades",
  "care",
  "odds-one-stage",
  "odds-two-stage",
  "yield",
  "pests",
  "fertilizers",
  "composter-materials",
  "radiant-colors",
] as const;
const CROP_COLUMN = "crop";

function Fold({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return (
    <div>
      <h3 className="mb-2 font-display text-subhead font-extrabold">
        {title} <span className="text-small font-bold text-muted tabular-nums">{count}</span>
      </h3>
      {count >= LONG_ROWS_OVER ? <LongRows total={count}>{children}</LongRows> : children}
    </div>
  );
}

export async function FarmingTables({
  farming,
  cropGrades,
  growth,
}: {
  farming: DataTable | null | undefined;
  cropGrades: DataTable | null | undefined;
  growth: DataTable | null | undefined;
}) {
  const locale = (await getLocale()) as Locale;
  const lang = HTML_LANG[locale];
  const [t, forage, crops, items] = await Promise.all([
    getTranslations("greennote"),
    loadedOrNone(() => listEntities("forage", { locale })),
    loadedOrNone(() => listEntities("crop", { locale })),
    loadedOrNone(() => listEntities("item", { locale })),
  ]);
  const byId = new Map<string, Entity>([...forage, ...crops, ...items].map((entity) => [entity.id, entity]));
  const lookup = (id: string) => byId.get(id);
  const byName = new Map<string, string>(
    [...items, ...forage, ...crops].map((entity) => [(entity.name.eng ?? "").trim().toLowerCase(), entity.id]),
  );
  const find = (name: string, itemId?: number) =>
    byName.get(name) ?? (itemId !== undefined && byId.has(`item.${itemId}`) ? `item.${itemId}` : undefined);

  const view = (section: DataSection) => {
    const linked = withNamedRefs(
      section.rows,
      section.columns.filter((column) => column.type === "items").map((column) => column.key),
      find,
    );
    const rows = linked.map((row) => {
      const name = row[CROP_COLUMN];
      if (section.id !== "crops" || typeof name !== "object" || name === null || Array.isArray(name)) return row;
      const ref = byName.get((name.eng ?? "").trim().toLowerCase());
      return ref ? { ...row, [CROP_COLUMN]: [{ name, ref }] } : row;
    });
    const columns: DataColumn[] = section.columns.map((column) =>
      section.id === "crops" && column.key === CROP_COLUMN ? { ...column, type: "items" } : column,
    );
    const shown = shownTable(columns, rows, locale, lookup);
    return <PlainTable columns={shown.columns} rows={shown.rows} lang={lang} />;
  };

  const cropSection = cropGrades?.sections.find((section) => section.id === "crops");
  const ruleSections = RULE_SECTIONS.flatMap((id) => farming?.sections.find((section) => section.id === id) ?? []);
  const stageSections = growth?.sections ?? [];

  const block = (section: DataSection, id: string) => {
    const title = localize(section.title, locale);
    const gap = section.id === YIELD_SECTION ? yieldGap(section.rows) : null;
    return (
      <div key={id} id={id} className="scroll-mt-20">
        <Fold title={title} count={section.rows.length}>
          {view(section)}
          {gap && <p className="mt-2 max-w-measure text-small text-muted">{t("yieldGap", { ...gap })}</p>}
        </Fold>
      </div>
    );
  };

  return (
    <>
      {cropSection && (
        <section id="crops" aria-labelledby="crops-title" className="scroll-mt-20">
          <LeafHeading id="crops-title" title={t("crops.title")} tone="gallery" variant="article" count={cropSection.rows.length} />
          <p className="mb-3 max-w-measure text-small">{t("crops.lead")}</p>
          {view({ ...cropSection, id: "crops" })}
        </section>
      )}
      {ruleSections.length > 0 && (
        <section id="farming-rules" aria-labelledby="farming-rules-title" className="scroll-mt-20">
          <LeafHeading id="farming-rules-title" title={t("rules.title")} tone="gallery" variant="article" />
          <p className="mb-3 max-w-measure text-small">{t("rules.lead")}</p>
          <div className="flex flex-col gap-4">{ruleSections.map((section) => block(section, section.id))}</div>
        </section>
      )}
      {stageSections.length > 0 && (
        <section id="stages" aria-labelledby="stages-title" className="scroll-mt-20">
          <LeafHeading id="stages-title" title={t("stagesFull.title")} tone="gallery" variant="article" />
          <p className="mb-3 max-w-measure text-small">{t("stagesFull.lead")}</p>
          <div className="flex flex-col gap-4">
            {stageSections.map((section) => block(section, `stages-${section.id}`))}
          </div>
        </section>
      )}
    </>
  );
}
