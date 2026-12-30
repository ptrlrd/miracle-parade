import type { Metadata, Viewport } from "next";
import { GOOGLE_ONLY_ROBOTS, isIndexedLocale } from "@/lib/index-policy";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import "@/app/globals.css";
import "@/lib/page-locale";
import AppShell from "@/app/components/shell/AppShell";
import { HTML_LANG, isLocale, PRERENDERED_LOCALES } from "@/i18n/locales";
import { messagesFor } from "@/i18n/messages";
import { clientMessages } from "@/lib/client-messages";
import { jsonLd, shareCardImages, shareImages, twitterCard } from "@/lib/seo";
import { PlanetSync } from "@/app/components/account/PlanetSync";
import { WearingSync } from "@/app/components/account/WearingSync";
import { TrackPrompt } from "@/app/components/account/TrackPrompt";
import { AskSite } from "@/app/components/shell/AskSite";
import { PublicPagesOnly } from "@/app/components/shell/PublicPagesOnly";
import { AnalyticsTag } from "@/app/components/analytics/AnalyticsTag";
import { ConsentBar } from "@/app/components/analytics/ConsentBar";
import { ASSETS_URL, BAR_COLOR, SITE_ICON, SITE_URL, SOCIAL_LINKS } from "@/lib/site";
import { IN_PAGE_LINKS_SCRIPT } from "@/lib/in-page-links";
import { DEFAULT_LOOK, LOOK_INIT_SCRIPT } from "@/lib/theme";
import { fontClasses } from "./fonts";

export const instant = false;

export function generateStaticParams() {
  return PRERENDERED_LOCALES.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: LayoutProps<"/[locale]">): Promise<Metadata> {
  const [t, { locale }] = await Promise.all([getTranslations("site"), params]);
  const images = isLocale(locale) ? shareCardImages(locale, "/", t("name")) : shareImages();
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: `${t("homeTitle")} | ${t("name")}`, template: `%s | ${t("name")}` },
    description: t("description"),
    openGraph: { type: "website", siteName: t("name"), images },
    twitter: twitterCard(images),
    icons: { icon: SITE_ICON, apple: `${ASSETS_URL}/app-logo-180.png` },
    appleWebApp: { capable: true, title: t("name"), statusBarStyle: "black-translucent" },
    ...(isLocale(locale) && !isIndexedLocale(locale) ? { robots: GOOGLE_ONLY_ROBOTS } : {}),
  };
}

export const viewport: Viewport = {
  themeColor: BAR_COLOR,
};

export default async function RootLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const messages = await messagesFor(locale);
  return (
    <html
      lang={HTML_LANG[locale]}
      data-theme={DEFAULT_LOOK}
      data-scroll-behavior="smooth"
      className={`${fontClasses(locale)} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: LOOK_INIT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: IN_PAGE_LINKS_SCRIPT }} />
        <link rel="alternate" type="application/rss+xml" title="Miracle Parade" href="/rss.xml" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: jsonLd({
              "@context": "https://schema.org",
              "@type": "WebSite",
              name: "Miracle Parade",
              alternateName: "Miracle Parade - Petit Planet Wiki",
              url: SITE_URL,
              inLanguage: HTML_LANG[locale],
              about: { "@type": "VideoGame", name: "Petit Planet", publisher: "HoYoverse" },
              publisher: {
                "@type": "Organization",
                name: "Miracle Parade",
                url: SITE_URL,
                logo: SITE_ICON,
                sameAs: ["https://github.com/ptrlrd/miracle-parade", ...SOCIAL_LINKS.map((link) => link.href)],
              },
            }),
          }}
        />
      </head>
      <body className="flex min-h-full flex-col">
        <NextIntlClientProvider locale={locale} messages={clientMessages(messages)} timeZone="UTC">
          <PlanetSync />
          <WearingSync />
          <Suspense fallback={null}>
            <PublicPagesOnly>
              {process.env.NODE_ENV === "production" && <AnalyticsTag />}
              <ConsentBar />
            </PublicPagesOnly>
          </Suspense>
          <TrackPrompt />
          <AppShell>{children}</AppShell>
          <Suspense fallback={null}>
            <PublicPagesOnly>
              <AskSite />
            </PublicPagesOnly>
          </Suspense>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
