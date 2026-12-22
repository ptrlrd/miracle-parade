import type { Metadata } from "next";
import { JumpRow } from "@/app/components/ui/JumpRow";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { getLocale, getTranslations } from "next-intl/server";
import { GuideCard } from "@/app/components/guides/GuideCard";
import { GuideDrawer } from "@/app/components/guides/GuideDrawer";
import { buttonClasses, Tag } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { GUIDE_CATEGORIES, listGuides, type Guide } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";
import { PageData } from "@/app/components/server/PageData";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return pageMetadata("/guides", { title: t("nav.guides"), description: t("guides.lead") });
}

export default async function GuidesPage() {
  const [t, locale, guides] = await Promise.all([
    getTranslations(),
    getLocale() as Promise<Locale>,
    listGuides(),
  ]);
  const groups = [...GUIDE_CATEGORIES, null]
    .map((category) => ({
      category,
      guides: guides.filter((guide) => (guide.category.value ?? null) === category),
    }))
    .filter((group) => group.guides.length > 0);

  const card = (guide: Guide) => (
    <li key={guide.id}>
      <GuideCard guide={guide} locale={locale} />
    </li>
  );

  return (
    <>
      <PageData
        href="/guides"
        titleKey="nav.guides"
        descriptionKey="guides.lead"
        kind="CollectionPage"
      />
      <PageBand
        title={t("nav.guides")}
        lead={t("guides.lead")}
        actions={
          <Link href="/contribute/guide" className={buttonClasses()}>
            {t("guides.write")}
          </Link>
        }
      />
      <PageBody>
        {groups.length > 1 && (
          <JumpRow
            label={t("guides.jumpTo")}
            chips={groups.map(({ category, guides }) => ({
              id: `category-${category ?? "other"}`,
              label: t(`guides.category.${category ?? "other"}`),
              count: guides.length,
            }))}
          />
        )}
        {groups.length === 0 ? (
          <p className="rounded-ctl bg-note px-3.5 py-2.5 text-small font-bold">
            {t("guides.empty")}
          </p>
        ) : (
          groups.map(({ category, guides }) => (
            <GuideDrawer
              key={category ?? "none"}
              id={`category-${category ?? "other"}`}
              title={t(`guides.category.${category ?? "other"}`)}
              count={guides.length}
            >
              <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">{guides.map(card)}</ul>
            </GuideDrawer>
          ))
        )}

        <p className="flex flex-wrap items-center gap-2 text-small text-muted">
          <Tag>{t("guides.communityTag")}</Tag>
          {t("guides.note")}
        </p>
      </PageBody>
    </>
  );
}
