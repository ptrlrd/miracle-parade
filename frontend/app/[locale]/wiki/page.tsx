import type { Metadata } from "next";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { getTranslations } from "next-intl/server";
import { PageData } from "@/app/components/server/PageData";
import { SectionArt } from "@/app/components/shell/SectionArt";
import { buttonClasses, Tag } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { listCommunitySections } from "@/lib/api";
import { COMMUNITY_ROOT, communitySectionHref } from "@/lib/community";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return pageMetadata(COMMUNITY_ROOT, { title: t("nav.wiki"), description: t("wiki.lead") });
}

export default async function CommunitySectionsPage() {
  const [t, sections] = await Promise.all([getTranslations(), listCommunitySections()]);
  return (
    <>
      <PageData
        href={COMMUNITY_ROOT}
        titleKey="nav.wiki"
        descriptionKey="wiki.lead"
        kind="CollectionPage"
      />
      <PageBand
        title={t("nav.wiki")}
        lead={t("wiki.lead")}
        actions={
          <Link href="/contribute/new" className={buttonClasses()}>
            {t("wiki.add")}
          </Link>
        }
      />
      <PageBody>

        {sections.length === 0 ? (
          <p className="mt-6 rounded-ctl bg-note px-3.5 py-2.5 text-small font-bold">
            {t("wiki.empty")}
          </p>
        ) : (
          <ul className="mt-6 grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
            {sections.map((section) => (
              <li key={section.slug}>
                <Link
                  href={communitySectionHref(section.slug)}
                  className="tile tile-lift flex h-full flex-col items-start gap-2 p-3 text-ink sm:flex-row sm:items-center sm:gap-3 sm:p-3.5"
                >
                  <SectionArt
                    section="community"
                    className="size-12 rounded-[0.875rem] sm:size-[3.75rem] sm:rounded-tile"
                  />
                  <span className="min-w-0">
                    <span className="block font-display text-lead leading-[1.1] font-extrabold break-words sm:text-subhead">
                      {section.name}
                    </span>
                    <span className="mt-0.5 block text-fine text-muted">
                      {t("home.pages", { count: section.count })}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}

        <p className="mt-8 flex flex-wrap items-center gap-2 text-small text-muted">
          <Tag>{t("guides.communityTag")}</Tag>
          {t("wiki.note")}
        </p>
      </PageBody>
    </>
  );
}
