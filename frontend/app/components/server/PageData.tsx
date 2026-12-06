import { getLocale, getTranslations } from "next-intl/server";
import type { Locale } from "@/i18n/locales";
import { HTML_LANG } from "@/i18n/locales";
import {
  absoluteUrl,
  clip,
  GAME_NAME,
  jsonLd,
  localePath,
  SITE_NAME,
} from "@/lib/seo";

type PageKind = "WebPage" | "CollectionPage" | "WebApplication";

export async function PageData({
  href,
  titleKey,
  descriptionKey,
  kind = "WebPage",
  parent,
}: {
  href: string;
  titleKey: string;
  descriptionKey: string;
  kind?: PageKind;
  parent?: { href: string; nameKey: string };
}) {
  const [locale, translate] = await Promise.all([
    getLocale() as Promise<Locale>,
    getTranslations(),
  ]);
  const t = translate as unknown as (key: string) => string;
  const url = absoluteUrl(localePath(href, locale));
  const name = t(titleKey);
  const crumbs = [
    { name: t("seo.home"), href: "/" },
    ...(parent ? [{ name: t(parent.nameKey), href: parent.href }] : []),
    { name, href },
  ];
  const data = [
    {
      "@context": "https://schema.org",
      "@type": kind,
      "@id": url,
      url,
      name: name.includes(SITE_NAME) ? name : `${name} - ${GAME_NAME}`,
      description: clip(t(descriptionKey), 300),
      inLanguage: HTML_LANG[locale],
      isPartOf: { "@type": "WebSite", name: SITE_NAME, url: absoluteUrl("/") },
      about: { "@type": "VideoGame", name: GAME_NAME, publisher: "HoYoverse" },
      ...(kind === "WebApplication"
        ? {
            applicationCategory: "GameApplication",
            operatingSystem: "Any",
            isAccessibleForFree: true,
            offers: { "@type": "Offer", price: 0, priceCurrency: "USD" },
          }
        : {}),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: crumbs.map((crumb, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: crumb.name,
        item: absoluteUrl(localePath(crumb.href, locale)),
      })),
    },
  ];
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: jsonLd(data) }}
    />
  );
}
