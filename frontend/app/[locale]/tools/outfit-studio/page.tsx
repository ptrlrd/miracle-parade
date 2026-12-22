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
import { listEntities } from "@/lib/api";
import { LOOK_PARAM, STUDIO_PATH } from "@/lib/character";
import { localize } from "@/lib/localize";
import { MODELS_URL } from "@/lib/site";
import { findStudioCard } from "@/lib/studio-card-meta";
import { cardCodeFromSearch, lookClothing, matchingSetName, searchFrom } from "@/lib/studio-share";
import { getStudioCatalog } from "@/lib/wardrobe";
import { localePath, pageMetadata } from "@/lib/seo";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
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
    <>
      <PageData
        href="/tools/outfit-studio"
        titleKey="studio.pageTitle"
        descriptionKey="studio.lead"
        kind="WebApplication"
        parent={{ href: "/tools", nameKey: "toolsPage.title" }}
      />
      <PageBand
        crumb={{ href: "/tools", label: t("nav.tools") }}
        title={t("studio.title")}
        actions={<StudioShareButton className="max-sm:hidden" />}
      />
      <PageBody className="gap-3 sm:gap-4 lg:gap-5">
        <Studio wardrobe={catalog.wardrobe} sets={catalog.sets} />
        <StudioSeo pieces={catalog.counts.pieces} sets={catalog.counts.sets} lead={t("studio.lead")} />
      </PageBody>
      <Suspense fallback={null}>
        <RequestTime />
      </Suspense>
    </>
  );
}

export default withMessages(["catchRecords", "studio", "tradeBoard", "uidImport"], OutfitStudioPage);
