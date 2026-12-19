import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageData } from "@/app/components/server/PageData";
import { PassportAction } from "@/app/components/passport/PassportAction";
import { PassportMaker } from "@/app/components/passport/PassportMaker";
import { TitleMark } from "@/app/components/icons/ArtMark";
import { SharePage } from "@/app/components/share/SharePage";
import { LeafHeading } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { faqPageData } from "@/lib/markdown";
import { absoluteUrl, jsonLd, pageMetadata } from "@/lib/seo";
import { samplePassportPath } from "@/lib/share-card/sample";
import { withMessages } from "@/app/components/shell/withMessages";

const STEPS = ["details", "portrait", "share"] as const;
const QUESTIONS = ["shown", "account", "uid", "shape", "remove"] as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("passportPage");
  return pageMetadata("/tools/passport", {
    title: t("pageTitle"),
    description: t("lead"),
    images: [{ url: absoluteUrl(samplePassportPath("wide")), width: 1200, height: 630, alt: t("sampleAlt") }],
  });
}

async function PassportPage() {
  const t = await getTranslations("passportPage");
  const nav = await getTranslations("nav");

  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/tools/passport"
        titleKey="passportPage.pageTitle"
        descriptionKey="passportPage.lead"
        kind="WebApplication"
        parent={{ href: "/tools", nameKey: "toolsPage.title" }}
      />
      <div className="sheet section-neighbors flex flex-col gap-7 p-3.5 sm:gap-9 sm:p-[1.625rem]">
        <header>
          <p className="text-fine">
            <Link href="/tools" className="link">
              {nav("tools")}
            </Link>
          </p>
          <div className="mt-1 flex items-center gap-2.5">
            <TitleMark name="planet" />
            <h1 className="min-w-0">{t("title")}</h1>
            <SharePage title={t("title")} className="ms-auto shrink-0" />
          </div>
        </header>

        <section className="grid items-center gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-9">
          <div className="flex flex-col items-start gap-4">
            <p className="max-w-measure text-base sm:text-lead">{t("what")}</p>
            <PassportAction />
            <p className="max-w-measure text-small text-muted">
              {t.rich("discord", {
                bot: (chunks) => (
                  <Link href="/tools/discord-bot" className="link">
                    {chunks}
                  </Link>
                ),
              })}
            </p>
          </div>
          <figure className="min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={samplePassportPath("wide")}
              alt={t("sampleAlt")}
              width={1200}
              height={630}
              decoding="async"
              className="block h-auto w-full rounded-panel border-2 border-line"
            />
            <figcaption className="mt-1.5 text-fine text-muted">{t("sampleNote")}</figcaption>
          </figure>
        </section>

        <PassportMaker />

        <section aria-labelledby="passport-steps">
          <LeafHeading id="passport-steps" title={t("stepsTitle")} tone="action" />
          <ol className="mt-3 grid gap-3 sm:grid-cols-3 sm:gap-4">
            {STEPS.map((key, index) => (
              <li key={key} className="panel flex min-w-0 flex-col gap-1 p-3.5!">
                <span className="font-display text-lead leading-tight font-extrabold text-ink">
                  {index + 1}. {t(`steps.${key}.title`)}
                </span>
                <span className="text-small">
                  {key === "portrait"
                    ? t.rich("steps.portrait.body", {
                        look: (chunks) => (
                          <Link href="/tools/outfit-studio" className="link">
                            {chunks}
                          </Link>
                        ),
                      })
                    : t(`steps.${key}.body`)}
                </span>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="passport-faq">
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: jsonLd(
                faqPageData(
                  QUESTIONS.map((key) => ({
                    question: t(`faq.${key}.q`),
                    answer: t(`faq.${key}.a`),
                  })),
                ),
              ),
            }}
          />
          <LeafHeading id="passport-faq" title={t("faqTitle")} tone="action" />
          <dl className="mt-3 grid gap-x-8 gap-y-4 lg:grid-cols-2">
            {QUESTIONS.map((key) => (
              <div key={key} className="max-w-measure">
                <dt className="font-display text-base font-extrabold text-ink">{t(`faq.${key}.q`)}</dt>
                <dd className="mt-1 text-small">{t(`faq.${key}.a`)}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}

export default withMessages(["biome", "browse", "catchRecords", "detail", "marketBoard", "passportMaker", "passportPage", "profit", "shareCard", "studio", "tradeBoard", "uidImport"], PassportPage);
