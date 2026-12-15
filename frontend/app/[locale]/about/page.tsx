import type { ReactNode } from "react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Heart } from "lucide-react";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { absoluteUrl, GAME_NAME, jsonLd, localePath, pageMetadata } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";

const REPOSITORY = "https://github.com/ptrlrd/miracle-parade";

const INSIDE = [
  { key: "entries", href: "/gallery" },
  { key: "data", href: "/data" },
  { key: "guides", href: "/guides" },
  { key: "dailies", href: "/dailies" },
  { key: "calendar", href: "/calendar" },
  { key: "news", href: "/news" },
] as const;
const HONEST = ["numbers", "tips", "edits", "changes"] as const;
const HELP = ["edits", "guides", "issues"] as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("about");
  return pageMetadata("/about", { title: t("title"), description: t("description") });
}

function outside(href: string) {
  return function OutsideLink(chunks: ReactNode) {
    return (
      <a href={href} target="_blank" rel="noopener" className="link">
        {chunks}
      </a>
    );
  };
}

function inside(href: string) {
  return function InsideLink(chunks: ReactNode) {
    return (
      <Link href={href} className="link">
        {chunks}
      </Link>
    );
  };
}

const LINKS = {
  changelog: inside("/changelog"),
  developers: inside("/developers"),
  contribute: inside("/contribute"),
  privacy: inside("/privacy"),
  github: outside(REPOSITORY),
  issues: outside(`${REPOSITORY}/issues`),
  artist: outside("https://mh-illustrations.com"),
};

export default async function AboutPage() {
  const [t, site, locale] = await Promise.all([
    getTranslations("about"),
    getTranslations("site"),
    getLocale() as Promise<Locale>,
  ]);
  const data = {
    "@context": "https://schema.org",
    "@type": "AboutPage",
    name: t("title"),
    description: t("description"),
    url: absoluteUrl(localePath("/about", locale)),
    inLanguage: HTML_LANG[locale],
    isPartOf: { "@type": "WebSite", name: site("name"), url: SITE_URL },
    about: { "@type": "VideoGame", name: GAME_NAME },
  };

  return (
    <div className="container-page pt-5 sm:pt-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(data) }} />
      <div className="sheet p-4 sm:p-[1.625rem]">
        <header className="max-w-measure">
          <h1>{t("title")}</h1>
          <p className="mt-3 text-lead">{t("lead")}</p>
        </header>

        <section aria-labelledby="about-why" className="panel mt-6 flex max-w-measure items-start gap-3.5">
          <span
            aria-hidden
            className="flex size-10 flex-none items-center justify-center rounded-full bg-action text-action-ink"
          >
            <Heart className="size-5" strokeWidth={2.6} />
          </span>
          <div>
            <h2 id="about-why" className="text-heading">
              {t("whyTitle")}
            </h2>
            <p className="mt-2 text-lead">{t("whyBody")}</p>
          </div>
        </section>

        <section aria-labelledby="about-inside" className="mt-8">
          <h2 id="about-inside" className="text-heading">
            {t("insideTitle")}
          </h2>
          <ul className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {INSIDE.map((item) => (
              <li key={item.key}>
                <Link
                  href={item.href}
                  className="panel block h-full transition-transform duration-150 hover:-translate-y-0.5"
                >
                  <span className="font-display text-lead font-extrabold text-ink">
                    {t(`inside.${item.key}.title`)}
                  </span>
                  <span className="mt-1 block text-fine text-muted">
                    {t(`inside.${item.key}.body`)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="about-honest" className="mt-8 max-w-measure">
          <h2 id="about-honest" className="text-heading">
            {t("honestTitle")}
          </h2>
          <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5">
            {HONEST.map((key) => (
              <li key={key}>{t.rich(`honest.${key}`, LINKS)}</li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="about-open" className="mt-8 max-w-measure">
          <h2 id="about-open" className="text-heading">
            {t("openTitle")}
          </h2>
          <p className="mt-2">{t.rich("openApi", LINKS)}</p>
          <p className="mt-2">{t.rich("openCode", LINKS)}</p>
        </section>

        <section aria-labelledby="about-help" className="mt-8 max-w-measure">
          <h2 id="about-help" className="text-heading">
            {t("helpTitle")}
          </h2>
          <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5">
            {HELP.map((key) => (
              <li key={key}>{t.rich(`help.${key}`, LINKS)}</li>
            ))}
          </ul>
          <p className="mt-3">{t.rich("privacyNote", LINKS)}</p>
        </section>

        <section aria-labelledby="about-fan" className="mt-8 max-w-measure border-t border-panel-edge pt-5">
          <h2 id="about-fan" className="text-heading">
            {t("fanTitle")}
          </h2>
          <p className="mt-2 text-small text-muted">{t("fanBody")}</p>
          <p className="mt-2 text-small text-muted">{t.rich("logoCredit", LINKS)}</p>
        </section>
      </div>
    </div>
  );
}
