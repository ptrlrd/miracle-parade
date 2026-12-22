import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PageData } from "@/app/components/server/PageData";
import { VoyageGuide } from "@/app/components/tools/VoyageGuide";
import { Tag } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { pageMetadata } from "@/lib/seo";
import { loadVoyage } from "@/lib/voyage-load";
import { SharePage } from "@/app/components/share/SharePage";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("voyage");
  return pageMetadata("/tools/starsea-voyage", {
    title: t("pageTitle"),
    description: t("lead"),
  });
}

async function StarseaVoyagePage() {
  const [locale, t] = await Promise.all([getLocale() as Promise<Locale>, getTranslations()]);
  const { zones, encounters } = await loadVoyage(locale);

  return (
    <>
      <PageData
        href="/tools/starsea-voyage"
        titleKey="voyage.pageTitle"
        descriptionKey="voyage.lead"
        kind="WebApplication"
        parent={{ href: "/tools", nameKey: "toolsPage.title" }}
      />
      <PageBand
        crumb={{ href: "/tools", label: t("nav.tools") }}
        title={t("voyage.title")}
        count={<Tag>{t("toolsPage.items.voyage.label")}</Tag>}
        lead={t("voyage.leadShort")}
        actions={
          <>
            <Link href="/starsea" className="link tap font-semibold">
              {t("voyage.backToStarsea")}
            </Link>
            <SharePage title={t("voyage.title")} />
          </>
        }
      />
      <PageBody>
        {zones.length > 0 ? (
          <VoyageGuide zones={zones} encounters={encounters} />
        ) : (
          <p className="rounded-ctl bg-note px-3.5 py-2.5 font-bold">
            {t("voyage.empty")}
          </p>
        )}
      </PageBody>
    </>
  );
}

export default withMessages(["voyage"], StarseaVoyagePage);
