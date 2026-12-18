import type { Metadata, Viewport } from "next";
import { GOOGLE_ONLY_ROBOTS, isIndexedLocale } from "@/lib/index-policy";
import { Baloo_2, Nunito, Zen_Maru_Gothic } from "next/font/google";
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
import { KookooSky } from "@/app/components/shell/Kookoo";
import { AnalyticsTag } from "@/app/components/analytics/AnalyticsTag";
import { ConsentBar } from "@/app/components/analytics/ConsentBar";
import { ASSETS_URL, BAR_COLOR, SITE_ICON, SITE_URL, SOCIAL_LINKS } from "@/lib/site";
import { DEFAULT_LOOK, LOOK_INIT_SCRIPT } from "@/lib/theme";

const text = Nunito({
  variable: "--font-text",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

const heading = Baloo_2({
  variable: "--font-heading",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

const jp = Zen_Maru_Gothic({
  variable: "--font-jp",
  weight: ["500", "700", "900"],
  subsets: ["latin"],
  preload: false,
  display: "swap",
});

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
      className={`${text.variable} ${heading.variable} ${jp.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: LOOK_INIT_SCRIPT }} />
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
        <KookooSky />
        <NextIntlClientProvider locale={locale} messages={clientMessages(messages)} timeZone="UTC">
          <PlanetSync />
          <WearingSync />
          {process.env.NODE_ENV === "production" && <AnalyticsTag />}
          <ConsentBar />
          <TrackPrompt />
          <AppShell>{children}</AppShell>
          <AskSite />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
