import { getLocale, getTranslations } from "next-intl/server";
import { StackedTable } from "@/app/components/data/StackedTable";
import { LeafHeading } from "@/app/components/ui";
import { EntryCard } from "@/app/components/ui/EntryCard";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { listEntities } from "@/lib/api";
import { loadTable } from "@/lib/data-blocks";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";

const HIDDEN_ROW = "Home scene id";

export async function StarseaPlanets() {
  const locale = (await getLocale()) as Locale;
  const [t, planets, table] = await Promise.all([
    getTranslations("starsea"),
    listEntities("planetoid", { locale }),
    loadTable("galaxy-comparison", locale),
  ]);
  const found = table?.sections.find((section) => section.id === "planet-choice");
  const keep = found?.source.rows.map((row) => !Object.values(row).some((cell) => typeof cell === "object" && cell !== null && !Array.isArray(cell) && cell.eng === HIDDEN_ROW));
  const choice = found && keep ? { ...found, rows: found.rows.filter((_, at) => keep[at]) } : found;
  return (
    <section id="planets" aria-labelledby="planets-title" className="scroll-mt-24">
      <span id="galaxy-comparison" aria-hidden className="block h-0 scroll-mt-24" />
      <LeafHeading id="planets-title" title={t("planetsTitle")} tone="starsea" variant="article" count={planets.length} />
      <p className="mb-3 max-w-measure text-small">{t("planetsLead")}</p>
      <ul className="grid gap-2 sm:grid-cols-3">
        {planets.map((planet) => (
          <li key={planet.id}>
            <EntryCard
              href={entityHref(planet)}
              title={localize(planet.name, locale)}
              tone="starsea"
              phone="row"
            />
          </li>
        ))}
      </ul>
      {choice && (
        <section id={choice.id} aria-labelledby={`${choice.id}-title`} className="mt-6 scroll-mt-24">
          <LeafHeading id={`${choice.id}-title`} as="h3" title={choice.title} tone="starsea" />
          <StackedTable columns={choice.columns} rows={choice.rows} lang={HTML_LANG[locale]} />
        </section>
      )}
    </section>
  );
}
