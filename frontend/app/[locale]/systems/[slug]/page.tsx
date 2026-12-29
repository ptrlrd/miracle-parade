import type { Metadata } from "next";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { GuideCard } from "@/app/components/guides/GuideCard";
import { PageData } from "@/app/components/server/PageData";
import { Icon } from "@/app/components/shell/icons";
import { ToolCard } from "@/app/components/tools/ToolCard";
import { buttonClasses, LeafHeading, TONE_CLASS } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { getEntity, listGuides } from "@/lib/api";
import { isRetitled, listDataTables } from "@/lib/data-tables";
import { tableHref } from "@/lib/table-href";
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
import { SharePage } from "@/app/components/share/SharePage";
import { VoyageSteps } from "@/app/components/systems/VoyageSteps";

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
  const [locale, t, allTopics, allGuides] = await Promise.all([
    getLocale() as Promise<Locale>,
    getTranslations(),
    loadedOrNone(listDataTables),
    loadedOrNone(listGuides),
  ]);
  const seenPages = new Set<string>();
  const topics = inListedOrder(system.topics, allTopics, (table) => table.key).filter((table) => {
    const target = tableHref(table.key);
    if (seenPages.has(target)) return false;
    seenPages.add(target);
    return true;
  });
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
    <>
      <PageData
        href={href}
        titleKey={`systems.items.${system.slug}.name`}
        descriptionKey={`systems.items.${system.slug}.body`}
        kind="CollectionPage"
        parent={{ href: "/systems", nameKey: "nav.systems" }}
      />
      <PageBand
        tone={TONE_CLASS[system.tone]}
        crumb={{ href: "/systems", label: t("nav.systems") }}
        title={t(`systems.items.${system.slug}.name`)}
        lead={t(`systems.items.${system.slug}.body`)}
        actions={<SharePage title={t(`systems.items.${system.slug}.name`)} />}
      />
      <PageBody>
        {system.slug === "starsea-voyage" && <VoyageSteps />}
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
                  <GuideCard guide={guide} locale={locale} />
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

        {topics.length > 0 && (
          <section aria-labelledby="system-topics">
            <LeafHeading
              id="system-topics"
              title={t("systems.topics")}
              tone={system.tone}
              variant="article"
              count={topics.length}
            />
            <ul className="flex flex-wrap gap-2">
              {topics.map((table) => (
                <li key={table.key}>
                  <Link href={tableHref(table.key)} className={buttonClasses({ variant: "secondary" })}>
                    {isRetitled(table.key) ? t(`data.tableTitle.${table.key}`) : localize(table.title, locale)}
                  </Link>
                </li>
              ))}
            </ul>
            {topics.some((table) => tableHref(table.key) === "/memos") && (
              <p className="mt-2 text-fine text-muted">{t("memosPage.keepsProgress")}</p>
            )}
          </section>
        )}
      </PageBody>
    </>
  );
}
