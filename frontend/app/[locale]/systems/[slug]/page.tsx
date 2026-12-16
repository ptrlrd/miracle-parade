import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { getSiteFormatter } from "@/i18n/server-format";
import { DataTableCard } from "@/app/components/data/DataTableCard";
import { GuideCard } from "@/app/components/guides/GuideCard";
import { PageData } from "@/app/components/server/PageData";
import { Icon } from "@/app/components/shell/icons";
import { ToolCard } from "@/app/components/tools/ToolCard";
import { buttonClasses, LeafHeading, TONE_CLASS } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { getEntity, listGuides } from "@/lib/api";
import { isRetitled, listDataTables } from "@/lib/data-tables";
import { localize } from "@/lib/localize";
import { pageMetadata } from "@/lib/seo";
import {
  findSystem,
  inListedOrder,
  loadedOrNone,
  sectionLink,
  SYSTEMS,
  type SectionLink,
} from "@/lib/systems";
import { toolLink } from "@/lib/tool-links";
import { TitleMark } from "@/app/components/icons/ArtMark";
import { SharePage } from "@/app/components/share/SharePage";

type Props = PageProps<"/[locale]/systems/[slug]">;

export function generateStaticParams() {
  return SYSTEMS.map((system) => ({ slug: system.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const system = findSystem(slug);
  if (!system) return {};
  const t = await getTranslations("systems");
  return pageMetadata(`/systems/${system.slug}`, {
    title: t(`items.${system.slug}.name`),
    description: t(`items.${system.slug}.body`),
  });
}

async function entityName(link: SectionLink, locale: Locale): Promise<string | null> {
  if (!link.entity) return null;
  const { kind, slug } = link.entity;
  const [entity] = await loadedOrNone(async () => [await getEntity(kind, slug)]);
  return entity ? localize(entity.name, locale) : null;
}

export default async function SystemPage({ params }: Props) {
  const { slug } = await params;
  const system = findSystem(slug);
  if (!system) notFound();
  const [locale, t, format, allTables, allGuides] = await Promise.all([
    getLocale() as Promise<Locale>,
    getTranslations(),
    getSiteFormatter(),
    loadedOrNone(listDataTables),
    loadedOrNone(listGuides),
  ]);
  const tables = inListedOrder(system.tables, allTables, (table) => table.key);
  const guides = inListedOrder(system.guides, allGuides, (guide) => guide.slug);
  const tools = system.tools.flatMap((href) => toolLink(href) ?? []);
  const sections = (
    await Promise.all(
      system.sections.map(async (href) => {
        const link = sectionLink(href);
        const label = link.entity ? await entityName(link, locale) : t(link.titleKey);
        return label ? { ...link, label } : null;
      }),
    )
  ).flatMap((link) => link ?? []);
  const href = `/systems/${system.slug}`;

  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href={href}
        titleKey={`systems.items.${system.slug}.name`}
        descriptionKey={`systems.items.${system.slug}.body`}
        kind="CollectionPage"
        parent={{ href: "/systems", nameKey: "nav.systems" }}
      />
      <div className={`sheet ${TONE_CLASS[system.tone]} flex flex-col gap-6 p-3.5 sm:p-[1.625rem]`}>
        <header>
          <p className="text-fine">
            <Link href="/systems" className="link">
              {t("nav.systems")}
            </Link>
          </p>
          <div className="mt-1 flex items-center gap-2.5">
            <TitleMark name={system.art} />
            <h1 className="min-w-0">{t(`systems.items.${system.slug}.name`)}</h1>
            <SharePage title={t(`systems.items.${system.slug}.name`)} className="ms-auto shrink-0" />
          </div>
          <p className="mt-2 max-w-measure text-small sm:text-base">
            {t(`systems.items.${system.slug}.body`)}
          </p>
        </header>

        {guides.length > 0 && (
          <section aria-labelledby="system-guides">
            <LeafHeading
              id="system-guides"
              title={t("systems.guides")}
              tone={system.tone}
              variant="article"
              count={guides.length}
            />
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {guides.map((guide) => (
                <li key={guide.id}>
                  <GuideCard
                    guide={guide}
                    locale={locale}
                    updated={t("guides.updated", {
                      date: format.dateTime(new Date(guide.updatedAt), {
                        dateStyle: "medium",
                        timeZone: "UTC",
                      }),
                    })}
                  />
                </li>
              ))}
            </ul>
          </section>
        )}

        {tools.length > 0 && (
          <section aria-labelledby="system-tools">
            <LeafHeading
              id="system-tools"
              title={t("systems.tools")}
              tone={system.tone}
              variant="article"
              count={tools.length}
            />
            <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {tools.map((tool) => (
                <li key={tool.key}>
                  <ToolCard
                    tool={tool}
                    title={t(`toolsPage.items.${tool.key}.title`)}
                    body={t(`toolsPage.items.${tool.key}.body`)}
                  />
                </li>
              ))}
            </ul>
          </section>
        )}

        {sections.length > 0 && (
          <section aria-labelledby="system-sections">
            <LeafHeading
              id="system-sections"
              title={t("systems.sections")}
              tone={system.tone}
              variant="article"
            />
            <ul className="flex flex-wrap gap-2">
              {sections.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className={buttonClasses({ variant: "secondary" })}>
                    {link.icon && <Icon name={link.icon} className="size-[1.125rem]" />}
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {tables.length > 0 && (
          <section aria-labelledby="system-tables">
            <LeafHeading
              id="system-tables"
              title={t("systems.tables")}
              tone={system.tone}
              variant="article"
              count={tables.length}
            />
            <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {tables.map((table) => (
                <li key={table.key}>
                  <DataTableCard
                    table={table}
                    locale={locale}
                    rows={t("data.rows", { count: table.rows })}
                    title={isRetitled(table.key) ? t(`data.tableTitle.${table.key}`) : undefined}
                  />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
