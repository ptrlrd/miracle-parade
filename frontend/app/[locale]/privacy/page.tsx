import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AnalyticsChoice } from "@/app/components/analytics/AnalyticsChoice";
import { pageMetadata } from "@/lib/seo";
import { PageData } from "@/app/components/server/PageData";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("privacy");
  return pageMetadata("/privacy", { title: t("title"), description: t("lead") });
}

const POINTS = ["reading", "analytics", "browser", "player", "signIn", "edits", "friendCard", "codeBoard", "blueprints", "tradeBoard", "questions", "catchRecords", "marketBoard", "marketScan", "passport", "discordBot", "askSite", "hoyolab", "overlay", "api", "none", "removal"] as const;

export default async function PrivacyPage() {
  const t = await getTranslations("privacy");
  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/privacy"
        titleKey="privacy.title"
        descriptionKey="privacy.lead"
        kind="WebPage"
      />
      <div className="sheet p-4 sm:p-[1.625rem]">
        <header className="max-w-measure">
          <h1>{t("title")}</h1>
          <p className="mt-3 text-lead">{t("lead")}</p>
        </header>
        <dl className="mt-6 flex max-w-measure flex-col gap-4">
          {POINTS.map((key) => (
            <div key={key} id={key} className="scroll-mt-24">
              <dt className="font-extrabold">{t(`${key}.title`)}</dt>
              <dd className="mt-1">
                {t(`${key}.body`)}
                {key === "analytics" && (
                  <div id="analytics-choice" className="panel mt-3 scroll-mt-24">
                    <AnalyticsChoice />
                  </div>
                )}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
