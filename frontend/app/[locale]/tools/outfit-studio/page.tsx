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
import {
  DRESS_CHARACTERS,
  DRESS_PARAM,
  dressCharacterBySlug,
  dressManifestUrl,
  neighborEntityId,
  type DressPerson,
} from "@/lib/dress-characters";
import { localize } from "@/lib/localize";
import { MODELS_URL } from "@/lib/site";
import { findStudioCard } from "@/lib/studio-card-meta";
import { cardCodeFromSearch, lookClothing, matchingSetName, searchFrom, splitCardCode } from "@/lib/studio-share";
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
  const { look, characterId } = splitCardCode(code);
  const character = characterId === null ? null : DRESS_CHARACTERS.find((each) => each.id === characterId) ?? null;
  const person = character ? (await getPeople(locale)).find((each) => each.id === character.id)?.name ?? null : null;
  const worn = lookClothing(look, clothing);
  const setName = matchingSetName(worn, clothing, sets);
  const name = setName ? localize(setName, locale) || t("customLook") : t("customLook");
  const title = person ? `${person} - ${name} - ${t("title")}` : `${name} - ${t("title")}`;
  const summary =
    worn.length > 0 ? t("share.metaDescription", { pieces: t("share.cardPieces", { count: worn.length }) }) : t("lead");
  const description = person ? `${person}: ${summary}` : summary;
  const shared = await pageMetadata(STUDIO_PATH, { title, description });
  const image = { url: card.url, width: card.width, height: card.height, alt: t("share.cardAlt", { name }) };
  const link = new URLSearchParams({ ...(character ? { [DRESS_PARAM]: character.slug } : {}), [LOOK_PARAM]: look });
  const url = `${localePath(STUDIO_PATH, locale)}?${link}`;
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

async function StudioPreload({ searchParams }: Props) {
  const wanted = (await searchParams).who;
  const who = Array.isArray(wanted) ? wanted[0] : wanted;
  if (!MODELS_URL) return null;
  if (who === undefined) {
    preload(`${MODELS_URL}/c/manifest.json`, { as: "fetch", crossOrigin: "anonymous" });
    preload(`${MODELS_URL}/c/body.glb`, { as: "fetch", crossOrigin: "anonymous" });
    return null;
  }
  const character = dressCharacterBySlug(who);
  if (character) preload(dressManifestUrl(character), { as: "fetch", crossOrigin: "anonymous" });
  return null;
}

async function getPeople(locale: Locale): Promise<DressPerson[]> {
  const neighbors = await listEntities("neighbor").catch(() => []);
  const byId = new Map(neighbors.map((entity) => [entity.id, entity]));
  return DRESS_CHARACTERS.map((character) => {
    const entity = byId.get(neighborEntityId(character));
    return {
      ...character,
      name: (entity && localize(entity.name, locale)) || character.slug,
      icon: entity?.icon ?? null,
    };
  });
}

async function OutfitStudioPage({ searchParams }: Props) {
  const [locale, t] = await Promise.all([getLocale() as Promise<Locale>, getTranslations()]);
  const [catalog, people] = await Promise.all([getStudioCatalog(locale), getPeople(locale)]);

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
        <Studio wardrobe={catalog.wardrobe} sets={catalog.sets} people={people} />
        <StudioSeo pieces={catalog.counts.pieces} sets={catalog.counts.sets} lead={t("studio.lead")} />
      </PageBody>
      <Suspense fallback={null}>
        <RequestTime />
        <StudioPreload searchParams={searchParams} />
      </Suspense>
    </>
  );
}

export default withMessages(["catchRecords", "marketBoard", "studio", "tradeBoard", "uidImport"], OutfitStudioPage);
