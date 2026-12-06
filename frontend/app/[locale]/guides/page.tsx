import type { Metadata } from "next";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { buttonClasses, LeafHeading, Tag } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { GUIDE_CATEGORIES, listGuides, type Guide } from "@/lib/api";
import { localize } from "@/lib/localize";
import { pageMetadata } from "@/lib/seo";
import { PageData } from "@/app/components/server/PageData";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return pageMetadata("/guides", { title: t("nav.guides"), description: t("guides.lead") });
}

export default async function GuidesPage() {
  const [t, format, locale, guides] = await Promise.all([
    getTranslations(),
    getFormatter(),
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
      <article className="panel flex h-full flex-col gap-1.5">
        <h3 className="text-subhead">
          <Link href={`/guides/${guide.slug}`} className="link">
            {localize(guide.name, locale)}
          </Link>
        </h3>
        <p className="text-small">{localize(guide.description, locale)}</p>
        <p className="mt-auto pt-1 text-fine text-muted">
          {t("guides.updated", {
            date: format.dateTime(new Date(guide.updatedAt), { dateStyle: "medium", timeZone: "UTC" }),
          })}
        </p>
      </article>
    </li>
  );

  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/guides"
        titleKey="nav.guides"
        descriptionKey="guides.lead"
        kind="CollectionPage"
      />
      <div className="sheet p-4 sm:p-[1.625rem]">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-[68ch]">
            <h1>{t("nav.guides")}</h1>
            <p className="mt-3 text-lead">{t("guides.lead")}</p>
          </div>
          <Link href="/contribute/guide" className={buttonClasses()}>
            {t("guides.write")}
          </Link>
        </header>

        {groups.length === 0 ? (
          <p className="mt-6 rounded-ctl bg-note px-3.5 py-2.5 text-small font-bold">
            {t("guides.empty")}
          </p>
        ) : (
          groups.map(({ category, guides }) => (
            <section key={category ?? "none"} className="mt-8">
              <LeafHeading
                title={t(`guides.category.${category ?? "other"}`)}
                tone="starsea"
                variant="article"
              />
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{guides.map(card)}</ul>
            </section>
          ))
        )}

        <p className="mt-8 flex flex-wrap items-center gap-2 text-small text-muted">
          <Tag>{t("guides.communityTag")}</Tag>
          {t("guides.note")}
        </p>
      </div>
    </div>
  );
}
