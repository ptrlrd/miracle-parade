import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Table2 } from "lucide-react";
import { SectionMark } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { listDataTables, type DataTableSummary } from "@/lib/data-tables";
import { localize } from "@/lib/localize";
import { pageMetadata } from "@/lib/seo";
import { PageData } from "@/app/components/server/PageData";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return pageMetadata("/data", { title: t("nav.data"), description: t("data.lead") });
}

const GROUPS = [
  {
    id: "neighbors",
    keys: [
      "friendship",
      "bond-levels",
      "neighbor-routines",
      "neighbor-requests",
      "neighbor-homes",
      "neighbor-stories",
      "neighbor-keepsakes",
      "neighbor-services",
      "letters",
      "voyage-companions",
      "traffic-quiz",
    ],
  },
  {
    id: "creatures",
    keys: ["creature-sizes", "creature-trivia", "catching", "omnidex", "omni-gallery"],
  },
  {
    id: "farming",
    keys: ["farming", "crop-grades", "crop-rules", "growth-stages", "flower-breeding", "cooking"],
  },
  {
    id: "home",
    keys: [
      "furniture-sets",
      "furniture-dyeing",
      "outfit-sets",
      "hair-dye",
      "home-rating",
      "vignettes",
      "upgrades",
    ],
  },
  {
    id: "starsea",
    keys: [
      "islets",
      "galaxy-comparison",
      "starsea-call-pools",
      "season-of-snowfall",
      "weather",
      "luca-arbor",
      "luca-fruits",
    ],
  },
  { id: "shops", keys: ["shops", "currencies", "item-sources"] },
  {
    id: "activities",
    keys: [
      "quests",
      "feature-unlocks",
      "daily-tasks",
      "rhythm-game",
      "achievements",
      "titles",
      "ranks-and-collectibles",
      "reactions",
    ],
  },
] as const;

type GroupId = (typeof GROUPS)[number]["id"] | "more";

function grouped(tables: DataTableSummary[]): { id: GroupId; tables: DataTableSummary[] }[] {
  const placed = new Set<string>();
  const groups: { id: GroupId; tables: DataTableSummary[] }[] = GROUPS.map((group) => {
    const order: readonly string[] = group.keys;
    const own = tables
      .filter((table) => order.includes(table.key))
      .sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
    for (const table of own) placed.add(table.key);
    return { id: group.id, tables: own };
  });
  groups.push({ id: "more", tables: tables.filter((table) => !placed.has(table.key)) });
  return groups.filter((group) => group.tables.length > 0);
}

export default async function DataIndexPage() {
  const [locale, t, tables] = await Promise.all([
    getLocale() as Promise<Locale>,
    getTranslations(),
    listDataTables(),
  ]);
  const groups = grouped(tables);
  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/data"
        titleKey="nav.data"
        descriptionKey="data.lead"
        kind="CollectionPage"
      />
      <div className="sheet section-starsea p-3.5 sm:p-[1.625rem]">
        <div className="flex items-center gap-2.5">
          <SectionMark tone="starsea" icon={Table2} className="size-8 sm:size-9" />
          <h1>{t("nav.data")}</h1>
        </div>
        <p className="mt-2 max-w-[68ch] text-small sm:text-base">{t("data.lead")}</p>
        {tables.length === 0 ? (
          <p className="mt-5 text-muted">{t("data.empty")}</p>
        ) : (
          <>
            <nav aria-label={t("data.sections")} className="mt-4 flex flex-wrap gap-1.5">
              {groups.map((group) => (
                <a
                  key={group.id}
                  href={`#${group.id}`}
                  className="inline-flex min-h-8 items-center rounded-full border-2 border-line bg-chip px-3 text-fine font-extrabold hover:border-line-strong"
                >
                  {t(`data.groups.${group.id}`)}
                  <span className="ml-1.5 text-muted tabular-nums">{group.tables.length}</span>
                </a>
              ))}
            </nav>
            {groups.map((group) => (
              <section key={group.id} id={group.id} aria-labelledby={`${group.id}-title`} className="mt-6">
                <h2 id={`${group.id}-title`}>{t(`data.groups.${group.id}`)}</h2>
                <ul className="mt-2.5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {group.tables.map((table) => (
                    <li key={table.key}>
                      <Link
                        href={`/data/${table.key}`}
                        className="panel block h-full transition-transform duration-150 hover:-translate-y-0.5"
                      >
                        <span className="font-display text-subhead font-extrabold text-ink">
                          {localize(table.title, locale)}
                        </span>
                        <span className="mt-1 block text-fine text-muted">
                          {t("data.rows", { count: table.rows })}
                        </span>
                        <span className="mt-1.5 block text-small">{localize(table.intro, locale)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
