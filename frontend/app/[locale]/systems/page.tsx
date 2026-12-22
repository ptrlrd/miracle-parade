import { entityPath } from "@/lib/entity-links";
import type { Metadata } from "next";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { getLocale, getTranslations } from "next-intl/server";
import { PageData } from "@/app/components/server/PageData";
import { Link } from "@/i18n/navigation";
import { localize } from "@/lib/localize";
import { toolLink } from "@/lib/tool-links";
import type { Locale } from "@/i18n/locales";
import { listGuides } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";
import { inListedOrder, loadedOrNone, sectionLink, SYSTEMS } from "@/lib/systems";
import { ArtMark } from "@/app/components/icons/ArtMark";
import { SharePage } from "@/app/components/share/SharePage";

const MAIN_LINKS = 5;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return pageMetadata("/systems", { title: t("nav.systems"), description: t("systems.lead") });
}

export default async function SystemsPage() {
  const [t, locale, guides] = await Promise.all([
    getTranslations(),
    getLocale() as Promise<Locale>,
    loadedOrNone(listGuides),
  ]);
  return (
    <>
      <PageData
        href="/systems"
        titleKey="nav.systems"
        descriptionKey="systems.lead"
        kind="CollectionPage"
      />
      <PageBand
        tone="section-starsea"
        title={t("nav.systems")}
        lead={t("systems.lead")}
        actions={<SharePage title={t("nav.systems")} />}
      />
      <PageBody>
        <ul className="grid gap-x-10 gap-y-8 lg:grid-cols-2">
          {SYSTEMS.map((system) => {
            const mainLinks = [
              ...system.sections.flatMap((href) => {
                const link = sectionLink(href);
                return link.entity ? [] : [{ href, label: t(link.titleKey) }];
              }),
              ...system.tools.flatMap((href) => {
                const tool = toolLink(href);
                return tool ? [{ href, label: t(`toolsPage.items.${tool.key}.title`) }] : [];
              }),
              ...inListedOrder(system.guides, guides, (guide) => guide.slug).map((guide) => ({
                href: entityPath({ kind: "guide", slug: guide.slug }),
                label: localize(guide.name, locale),
              })),
            ].slice(0, MAIN_LINKS);
            return (
              <li key={system.slug} className="flex flex-col gap-2 border-t-2 border-ink pt-4">
                <div className="flex items-center gap-3">
                  <ArtMark name={system.art} className="size-10 shrink-0 sm:size-12" />
                  <h2 className="min-w-0 font-display text-lead font-extrabold text-ink">
                    <Link href={`/systems/${system.slug}`} className="link tap text-ink!">
                      {t(`systems.items.${system.slug}.name`)}
                    </Link>
                  </h2>
                </div>
                <p className="line-clamp-2 max-w-measure text-small">{t(`systems.items.${system.slug}.body`)}</p>
                <ul className="flex flex-wrap gap-x-4 gap-y-1 text-small">
                  {mainLinks.map((link) => (
                    <li key={link.href}>
                      <Link href={link.href} className="link font-bold">
                        {link.label}
                      </Link>
                    </li>
                  ))}
                  <li>
                    <Link href={`/systems/${system.slug}`} className="link font-extrabold">
                      {t("systems.openHub")}
                    </Link>
                  </li>
                </ul>
              </li>
            );
          })}
        </ul>
      </PageBody>
    </>
  );
}
