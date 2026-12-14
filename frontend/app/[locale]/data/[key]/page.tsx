import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Table2 } from "lucide-react";
import { ArborGlance } from "@/app/components/data/ArborGlance";
import { DataSectionTable } from "@/app/components/data/DataSectionTable";
import { LeafHeading, SectionMark } from "@/app/components/ui";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { getGuide, listEntities } from "@/lib/api";
import { clothingNumber, studioHref } from "@/lib/character";
import { getDataTable, type DataTable } from "@/lib/data-tables";
import { shownTable } from "@/lib/data-view";
import { localize } from "@/lib/localize";
import { ARBOR_TABLE } from "@/lib/luca-arbor";
import { arborGlance } from "@/lib/luca-arbor-glance";
import {
  absoluteUrl,
  alternatesFor,
  GAME_NAME,
  jsonLd,
  localePath,
  clip,
  fitTitle,
  shareMeta,
} from "@/lib/seo";
import { buildTimeSlugs, PUBLIC_API_URL, TABLE_GUIDES } from "@/lib/site";
import { systemsForTable } from "@/lib/systems";
import { ENTITY_KINDS, type Entity } from "@/types/game-data";

type Props = PageProps<"/[locale]/data/[key]">;

const OUTFIT_SETS = "outfit-sets";

export function generateStaticParams() {
  return buildTimeSlugs("key");
}

function rowCount(table: DataTable): number {
  return table.sections.reduce((sum, section) => sum + section.rows.length, 0);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { key } = await params;
  const [locale, t, table] = await Promise.all([
    getLocale() as Promise<Locale>,
    getTranslations(),
    getDataTable(key),
  ]);
  if (!table) return {};
  const name = localize(table.title, locale);
  const { title, shown } = fitTitle(name);
  const counted = t("data.description", { name, count: rowCount(table), game: GAME_NAME });
  const intro = localize(table.intro ?? {}, locale);
  const description = clip(intro.length >= 70 ? intro : [intro, counted].filter(Boolean).join(" "));
  const href = `/data/${key}`;
  return {
    title,
    description,
    alternates: alternatesFor(href, locale),
    openGraph: shareMeta(locale, { title: shown, description, href }),
    twitter: { card: "summary_large_image" },
  };
}

export default async function DataTablePage({ params }: Props) {
  const { key } = await params;
  const [locale, t, table, lists] = await Promise.all([
    getLocale() as Promise<Locale>,
    getTranslations(),
    getDataTable(key),
    Promise.all(ENTITY_KINDS.map((kind) => listEntities(kind))),
  ]);
  if (!table) notFound();
  const guide = TABLE_GUIDES[key] ? await getGuide(TABLE_GUIDES[key]) : null;
  const byId = new Map<string, Entity>(lists.flat().map((entity) => [entity.id, entity]));
  const name = localize(table.title, locale);
  const intro = localize(table.intro ?? {}, locale);
  const url = absoluteUrl(localePath(`/data/${key}`, locale));
  const partOf = systemsForTable(key);
  const glance = key === ARBOR_TABLE ? arborGlance(table, locale) : null;

  const sections = table.sections.map((section) => {
    const shown = shownTable(section.columns, section.rows, locale, (id) => byId.get(id));
    if (key === OUTFIT_SETS) {
      shown.columns.push({ key: "studio", label: t("studio.onCharacter"), type: "items" });
      shown.rows.forEach((row, at) => {
        const pieces = section.rows[at].pieces;
        const worn = (Array.isArray(pieces) ? pieces : []).flatMap(
          (item) => clothingNumber(item.ref) ?? [],
        );
        row.push(worn.length > 0 ? [{ name: t("studio.seeSet"), href: studioHref(worn) }] : null);
      });
    }
    return { id: section.id, title: localize(section.title, locale), ...shown };
  });

  const data = [
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      "@id": url,
      url,
      name: `${name} - ${GAME_NAME}`,
      description: intro || t("data.description", { name, count: rowCount(table), game: GAME_NAME }),
      isAccessibleForFree: true,
      creator: { "@type": "Organization", name: t("site.name"), url: absoluteUrl("/") },
      about: { "@type": "VideoGame", name: GAME_NAME, publisher: "HoYoverse" },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { name: t("seo.home"), href: "/" },
        { name: t("nav.data"), href: "/data" },
        { name, href: `/data/${key}` },
      ].map((item, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: item.name,
        item: absoluteUrl(localePath(item.href, locale)),
      })),
    },
  ];

  return (
    <div className="container-page pt-5 sm:pt-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(data) }} />
      <div className="sheet section-starsea flex flex-col gap-5 p-3.5 sm:p-[1.625rem]">
        <header>
          <p className="text-fine">
            <Link href="/data" className="link">
              {t("nav.data")}
            </Link>
          </p>
          <div className="mt-1 flex items-center gap-2.5">
            <SectionMark tone="starsea" icon={Table2} className="size-8 sm:size-9" />
            <h1>{name}</h1>
          </div>
          {intro && <p className="mt-2 max-w-[68ch] text-small sm:text-base">{intro}</p>}
          {guide && (
            <p className="mt-2 text-small sm:text-base">
              <Link href={`/guides/${guide.slug}`} className="link font-extrabold">
                {localize(guide.name, locale)}
              </Link>
            </p>
          )}
          {partOf.length > 0 && (
            <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-fine">
              <span className="text-muted">{t("systems.partOf")}</span>
              {partOf.map((system) => (
                <Link key={system.slug} href={`/systems/${system.slug}`} className="link">
                  {t(`systems.items.${system.slug}.name`)}
                </Link>
              ))}
            </p>
          )}
          <p className="mt-2 text-fine text-muted">
            {t("data.source", { count: rowCount(table) })}{" "}
            <a href={`${PUBLIC_API_URL}/v1/datasets/${key}`} className="link">
              {t("data.json")}
            </a>
          </p>
          {sections.length > 1 && (
            <nav aria-label={t("data.sections")} className="mt-3 flex flex-wrap gap-1.5">
              {sections.map((section) => (
                <a
                  key={section.id}
                  href={`#${section.id}`}
                  className="inline-flex min-h-8 items-center rounded-full border-2 border-line bg-chip px-3 text-fine font-extrabold hover:border-line-strong"
                >
                  {section.title}
                  <span className="ml-1.5 text-muted tabular-nums">{section.rows.length}</span>
                </a>
              ))}
            </nav>
          )}
        </header>
        {glance && <ArborGlance glance={glance} lang={HTML_LANG[locale]} />}
        {sections.map((section) => (
          <section key={section.id} id={section.id} aria-labelledby={`${section.id}-title`}>
            <LeafHeading
              id={`${section.id}-title`}
              title={section.title}
              tone="starsea"
              icon={Table2}
              variant="article"
              count={section.rows.length}
            />
            <DataSectionTable columns={section.columns} rows={section.rows} lang={HTML_LANG[locale]} />
          </section>
        ))}
      </div>
    </div>
  );
}
