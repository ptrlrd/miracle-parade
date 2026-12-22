import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { GiftFinder } from "@/app/components/tools/GiftFinder";
import type { Locale } from "@/i18n/locales";
import { listEntities, resolveRefs } from "@/lib/api";
import { entityHref } from "@/lib/entity-links";
import { carriedTags, tagDictionary, tagsOf } from "@/lib/tags";
import { tagThing } from "@/lib/taste-chips";
import {
  ALSO_DISLIKES,
  type GiftCarrier,
  ALSO_LIKES,
  tasteThings,
  type GiftNeighbor,
  type GiftThing,
} from "@/lib/gift-tastes";
import { localize } from "@/lib/localize";
import { artSource } from "@/lib/placeholder-art";
import { pageMetadata } from "@/lib/seo";
import type { Entity, EntityRef, Localized } from "@/types/game-data";
import { PageData } from "@/app/components/server/PageData";
import { SharePage } from "@/app/components/share/SharePage";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { withMessages } from "@/app/components/shell/withMessages";

const REF_BATCH = 150;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("gifts");
  return pageMetadata("/tools/gifts", { title: t("pageTitle"), description: t("lead") });
}

async function entitiesFor(refs: EntityRef[]): Promise<Map<string, Entity>> {
  const unique = [...new Map(refs.map((ref) => [ref.id, ref])).values()];
  const batches: EntityRef[][] = [];
  for (let at = 0; at < unique.length; at += REF_BATCH) {
    batches.push(unique.slice(at, at + REF_BATCH));
  }
  const found = await Promise.all(batches.map((batch) => resolveRefs(batch)));
  return new Map(found.flat().map((entity) => [entity.id, entity]));
}

async function GiftFinderPage() {
  const [locale, t, list, dictionary, clothing, furniture] = await Promise.all([
    getLocale() as Promise<Locale>,
    getTranslations(),
    listEntities("neighbor"),
    tagDictionary(),
    listEntities("clothing"),
    listEntities("furniture"),
  ]);
  const entities = await entitiesFor(
    list.flatMap((neighbor) => [
      ...(neighbor.lovedGifts ?? []),
      ...(neighbor.likedGifts ?? []),
      ...(neighbor.dislikedGifts ?? []),
    ]),
  );
  const things = (refs: readonly EntityRef[] | undefined): GiftThing[] =>
    (refs ?? []).flatMap((ref) => {
      const entity = entities.get(ref.id);
      return entity
        ? [
            {
              key: entity.id,
              name: localize(entity.name, locale),
              href: entityHref(entity),
              art: artSource(entity),
            },
          ]
        : [];
    });
  const read = (text: Localized) => localize(text, locale);

  const pool = { furniture, clothing };
  const tagThings = (ids: readonly string[]): GiftThing[] => ids.map((id) => tagThing(id, dictionary, locale, pool));
  const wanted = new Set(list.flatMap((neighbor) => [...tagsOf(neighbor.likedTags), ...tagsOf(neighbor.dislikedTags)]));
  const carriers: GiftCarrier[] = [...clothing, ...furniture].flatMap((entity) => {
    const tags = carriedTags(entity).filter((id) => wanted.has(id));
    return tags.length > 0 || list.some((n) => [...n.lovedGifts, ...n.likedGifts, ...(n.dislikedGifts ?? [])].some((ref) => ref.id === entity.id))
      ? [{ key: entity.id, name: localize(entity.name, locale), href: entityHref(entity), art: artSource(entity), tags }]
      : [];
  });

  const neighbors: GiftNeighbor[] = list.map((neighbor) => ({
    id: neighbor.id,
    name: localize(neighbor.name, locale),
    href: entityHref(neighbor),
    art: artSource(neighbor),
    loved: things(neighbor.lovedGifts),
    liked: things(neighbor.likedGifts),
    alsoLikes: tasteThings(neighbor.extra, ALSO_LIKES, read),
    disliked: things(neighbor.dislikedGifts),
    alsoDislikes: tasteThings(neighbor.extra, ALSO_DISLIKES, read),
    likedTags: tagThings(tagsOf(neighbor.likedTags)),
    dislikedTags: tagThings(tagsOf(neighbor.dislikedTags)),
    likedTagIds: tagsOf(neighbor.likedTags),
    dislikedTagIds: tagsOf(neighbor.dislikedTags),
    giftable: neighbor.role !== "npc",
    noProfile: neighbor.giftProfile?.value === "none",
  }));

  return (
    <>
      <PageData
        href="/tools/gifts"
        titleKey="gifts.pageTitle"
        descriptionKey="gifts.lead"
        kind="WebApplication"
        parent={{ href: "/tools", nameKey: "toolsPage.title" }}
      />
      <PageBand
        crumb={{ href: "/tools", label: t("nav.tools") }}
        title={t("gifts.title")}
        lead={t("gifts.lead")}
        actions={<SharePage title={t("gifts.title")} />}
      />
      <PageBody>
        {neighbors.length > 0 ? (
          <GiftFinder
            neighbors={neighbors}
            carriers={carriers}
            tasteLabels={{
              loves: t.raw("detail.gameInfo.loves") as string,
              likes: t.raw("detail.gameInfo.likes") as string,
              dislikes: t.raw("detail.gameInfo.dislikes") as string,
              furniture: t("kinds.furniture"),
              clothing: t("kinds.clothing"),
            }}
          />
        ) : (
          <p className="rounded-ctl bg-note px-3.5 py-2.5 font-bold">{t("gifts.empty")}</p>
        )}
      </PageBody>
    </>
  );
}

export default withMessages(["gifts"], GiftFinderPage);
