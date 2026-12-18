import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { IconBrowser } from "@/app/components/developers/IconBrowser";
import { PageData } from "@/app/components/server/PageData";
import { Link } from "@/i18n/navigation";
import { pageMetadata } from "@/lib/seo";
import { PUBLIC_API_URL } from "@/lib/site";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("iconIndex");
  return pageMetadata("/developers/icons", { title: t("pageTitle"), description: t("lead") });
}

async function IconIndexPage() {
  const t = await getTranslations();
  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/developers/icons"
        titleKey="iconIndex.pageTitle"
        descriptionKey="iconIndex.lead"
        kind="WebPage"
        parent={{ href: "/developers", nameKey: "developers.title" }}
      />
      <div className="sheet flex flex-col gap-4 p-4 sm:gap-5 sm:p-[1.625rem]">
        <header className="max-w-measure">
          <p className="text-fine">
            <Link href="/developers" className="link">
              {t("developers.title")}
            </Link>
          </p>
          <h1 className="mt-1">{t("iconIndex.title")}</h1>
          <p className="mt-3">{t("iconIndex.lead")}</p>
          <pre className="mt-3 overflow-x-auto rounded-ctl bg-panel-edge px-3.5 py-3 text-small">
            <code>{`GET ${PUBLIC_API_URL}/v1/icons?group=currency`}</code>
          </pre>
          <p className="mt-3 text-small text-muted">{t("iconIndex.terms")}</p>
        </header>
        <IconBrowser />
      </div>
    </div>
  );
}

export default withMessages(["iconIndex"], IconIndexPage);
