import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { preload } from "react-dom";
import { getLocale, getTranslations } from "next-intl/server";
import { PageData } from "@/app/components/server/PageData";
import { Studio } from "@/app/components/studio/Studio";
import { StudioSeo } from "@/app/components/studio/StudioSeo";
import { StudioShareButton } from "@/app/components/studio/StudioShareButton";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { listEntities } from "@/lib/api";
import { LOOK_PARAM, STUDIO_PATH } from "@/lib/character";
import { localize } from "@/lib/localize";
import { MODELS_URL } from "@/lib/site";
import { findStudioCard } from "@/lib/studio-card-meta";
import { cardCodeFromSearch, lookClothing, matchingSetName, searchFrom } from "@/lib/studio-share";
import { getStudioCatalog } from "@/lib/wardrobe";
import { localePath, pageMetadata } from "@/lib/seo";
import { TitleMark } from "@/app/components/icons/ArtMark";
import { withMessages } from "@/app/components/shell/withMessages";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

async function sharedLookMetadata(code: string, generic: Metadata): Promise<Metadata | null> {
  const card = await findStudioCard(code);
  if (!card) return null;
  const [t, locale] = await Promise.all([getTranslations("studio"), getLocale() as Promise<Locale>]);
  const [clothing, sets] = await Promise.all([listEntities("clothing"), listEntities("outfit-set")]).catch(
    () => [[], []] as const,
  );
  const worn = lookClothing(code, clothing);
  const setName = matchingSetName(worn, clothing, sets);
  const name = setName ? localize(setName, locale) || t("customLook") : t("customLook");
  const title = `${name} - ${t("title")}`;
  const description =
    worn.length > 0 ? t("share.metaDescription", { pieces: t("share.cardPieces", { count: worn.length }) }) : t("lead");
  const shared = await pageMetadata(STUDIO_PATH, { title, description });
  const image = { url: card.url, width: card.width, height: card.height, alt: t("share.cardAlt", { name }) };
  const url = `${localePath(STUDIO_PATH, locale)}?${new URLSearchParams({ [LOOK_PARAM]: code })}`;
  return {
    ...shared,
    alternates: generic.alternates,
    openGraph: { ...shared.openGraph, url, images: [image] },
    twitter: { card: "summary_large_image", images: [image] },
  };
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const t = await getTranslations("studio");
  const generic = await pageMetadata(STUDIO_PATH, {
    title: t("pageTitle"),
    description: t("lead"),
  });
  const code = cardCodeFromSearch(searchFrom(await searchParams));
  if (!code) return generic;
  try {
    return (await sharedLookMetadata(code, generic)) ?? generic;
  } catch {
    return generic;
  }
}

async function RequestTime() {
  await connection();
  return null;
}

async function OutfitStudioPage() {
  const [locale, t] = await Promise.all([getLocale() as Promise<Locale>, getTranslations()]);
  const catalog = await getStudioCatalog(locale);
  if (MODELS_URL) {
    preload(`${MODELS_URL}/c/manifest.json`, { as: "fetch", crossOrigin: "anonymous" });
    preload(`${MODELS_URL}/c/body.glb`, { as: "fetch", crossOrigin: "anonymous" });
  }

  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/tools/outfit-studio"
        titleKey="studio.pageTitle"
        descriptionKey="studio.lead"
        kind="WebApplication"
        parent={{ href: "/tools", nameKey: "toolsPage.title" }}
      />
      <div className="sheet section-clothing flex flex-col gap-3 p-3.5 sm:gap-4 sm:p-[1.625rem] lg:gap-5">
        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div className="min-w-0">
            <p className="text-fine">
              <Link href="/tools" className="link">
                {t("nav.tools")}
              </Link>
            </p>
            <div className="mt-1 flex items-center gap-2.5">
              <TitleMark name="mannequin" />
              <h1>{t("studio.title")}</h1>
            </div>
          </div>
          <StudioShareButton className="max-sm:hidden" />
        </header>
        <Studio wardrobe={catalog.wardrobe} sets={catalog.sets} />
        <StudioSeo pieces={catalog.counts.pieces} sets={catalog.counts.sets} lead={t("studio.lead")} />
      </div>
      <Suspense fallback={null}>
        <RequestTime />
      </Suspense>
    </div>
  );
}

export default withMessages(["catchRecords", "studio", "tradeBoard", "uidImport"], OutfitStudioPage);
