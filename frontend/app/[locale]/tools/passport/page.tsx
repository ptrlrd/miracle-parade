import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageData } from "@/app/components/server/PageData";
import { PassportAction } from "@/app/components/passport/PassportAction";
import { PassportMaker } from "@/app/components/passport/PassportMaker";
import { SharePage } from "@/app/components/share/SharePage";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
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
    <>
      <PageData
        href="/tools/passport"
        titleKey="passportPage.pageTitle"
        descriptionKey="passportPage.lead"
        kind="WebApplication"
        parent={{ href: "/tools", nameKey: "toolsPage.title" }}
      />
      <PageBand
        crumb={{ href: "/tools", label: nav("tools") }}
        title={t("title")}
        lead={t("what")}
        actions={<SharePage title={t("title")} />}
      >
        <div className="mt-4 flex flex-col items-start gap-3">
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
      </PageBand>
      <PageBody>
        <figure className="min-w-0 max-w-[40rem]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={samplePassportPath("wide")}
            alt={t("sampleAlt")}
            width={1200}
            height={630}
            decoding="async"
            className="block h-auto w-full rounded-ctl border border-line"
          />
          <figcaption className="mt-1.5 text-fine text-muted">{t("sampleNote")}</figcaption>
        </figure>

        <PassportMaker />

        <section aria-labelledby="passport-steps">
          <h2 id="passport-steps" className="text-heading">{t("stepsTitle")}</h2>
          <ol className="mt-3 grid gap-3 sm:grid-cols-3 sm:gap-4">
            {STEPS.map((key, index) => (
              <li key={key} className="flex min-w-0 flex-col gap-1 border-t-2 border-ink pt-3">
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
          <h2 id="passport-faq" className="text-heading">{t("faqTitle")}</h2>
          <dl className="mt-3 grid gap-x-8 gap-y-4 lg:grid-cols-2">
            {QUESTIONS.map((key) => (
              <div key={key} className="max-w-measure">
                <dt className="font-display text-base font-extrabold text-ink">{t(`faq.${key}.q`)}</dt>
                <dd className="mt-1 text-small">{t(`faq.${key}.a`)}</dd>
              </div>
            ))}
          </dl>
        </section>
      </PageBody>
    </>
  );
}

export default withMessages(["biome", "browse", "catchRecords", "detail", "marketBoard", "passportMaker", "passportPage", "profit", "shareCard", "studio", "tradeBoard", "uidImport"], PassportPage);
