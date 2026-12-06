import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Table2 } from "lucide-react";
import {
  DataSectionTable,
  type ShownCell,
  type ShownColumn,
} from "@/app/components/data/DataSectionTable";
import { LeafHeading, SectionMark } from "@/app/components/ui";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { listEntities } from "@/lib/api";
import { getDataTable, type DataCell, type DataItem, type DataTable } from "@/lib/data-tables";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import {
  absoluteUrl,
  alternatesFor,
  GAME_NAME,
  jsonLd,
  localePath,
  shareImages,
} from "@/lib/seo";
import { buildTimeSlugs, PUBLIC_API_URL } from "@/lib/site";
import { ENTITY_KINDS, type Entity, type Localized } from "@/types/game-data";

type Props = PageProps<"/[locale]/data/[key]">;

export function generateStaticParams() {
  return buildTimeSlugs("key");
}

function isLocalized(cell: DataCell): cell is Localized {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell);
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
  const title = `${name} - ${GAME_NAME}`;
  const description =
    localize(table.intro ?? {}, locale) ||
    t("data.description", { name, count: rowCount(table), game: GAME_NAME });
  const href = `/data/${key}`;
  return {
    title,
    description,
    alternates: alternatesFor(href, locale),
    openGraph: { title, description, url: localePath(href, locale), images: shareImages() },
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
  const byId = new Map<string, Entity>(lists.flat().map((entity) => [entity.id, entity]));
  const name = localize(table.title, locale);
  const intro = localize(table.intro ?? {}, locale);
  const url = absoluteUrl(localePath(`/data/${key}`, locale));

  const shownItem = (item: DataItem) => {
    const entity = item.ref ? byId.get(item.ref) : undefined;
    return {
      name: entity ? localize(entity.name, locale) : localize(item.name, locale),
      ...(item.qty === undefined ? {} : { qty: item.qty }),
      ...(entity ? { href: entityHref(entity) } : {}),
      ...(entity?.icon ? { icon: entity.icon } : {}),
    };
  };
  const shownCell = (cell: DataCell): ShownCell => {
    if (cell === null || cell === undefined || cell === "") return null;
    if (typeof cell === "number" || typeof cell === "string") return cell;
    if (Array.isArray(cell)) return cell.length > 0 ? cell.map(shownItem) : null;
    return isLocalized(cell) ? localize(cell, locale) || null : null;
  };

  const sections = table.sections.map((section) => {
    const columns: ShownColumn[] = section.columns.map((column) => ({
      key: column.key,
      label: localize(column.label, locale),
      type: column.type,
    }));
    return {
      id: section.id,
      title: localize(section.title, locale),
      columns,
      rows: section.rows.map((row) => columns.map((column) => shownCell(row[column.key]))),
    };
  });

  const data = [
    {
      "@context": "https://schema.org",
      "@type": "Dataset",
      "@id": url,
      url,
      name: `${name} - ${GAME_NAME}`,
      description: intro || t("data.description", { name, count: rowCount(table), game: GAME_NAME }),
      isAccessibleForFree: true,
      creator: { "@type": "Organization", name: t("site.name"), url: absoluteUrl("/") },
      about: { "@type": "VideoGame", name: GAME_NAME, publisher: "HoYoverse" },
      distribution: [
        {
          "@type": "DataDownload",
          encodingFormat: "application/json",
          contentUrl: `${PUBLIC_API_URL}/v1/datasets/${key}`,
        },
      ],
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
