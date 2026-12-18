import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { GiftFinder } from "@/app/components/tools/GiftFinder";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { listEntities, resolveRefs } from "@/lib/api";
import { entityHref } from "@/lib/entity-links";
import {
  ALSO_DISLIKES,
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
import { TitleMark } from "@/app/components/icons/ArtMark";
import { SharePage } from "@/app/components/share/SharePage";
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
  const [locale, t, list] = await Promise.all([
    getLocale() as Promise<Locale>,
    getTranslations(),
    listEntities("neighbor"),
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
  }));

  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/tools/gifts"
        titleKey="gifts.pageTitle"
        descriptionKey="gifts.lead"
        kind="WebApplication"
        parent={{ href: "/tools", nameKey: "toolsPage.title" }}
      />
      <div className="sheet section-neighbors flex flex-col gap-6 p-3.5 sm:p-[1.625rem]">
        <header>
          <p className="text-fine">
            <Link href="/tools" className="link">
              {t("nav.tools")}
            </Link>
          </p>
          <div className="mt-1 flex items-center gap-2.5">
            <TitleMark name="gift" />
            <h1 className="min-w-0">{t("gifts.title")}</h1>
            <SharePage title={t("gifts.title")} className="ms-auto shrink-0" />
          </div>
          <p className="mt-2 max-w-measure text-small sm:text-base">{t("gifts.lead")}</p>
        </header>
        {neighbors.length > 0 ? (
          <GiftFinder neighbors={neighbors} />
        ) : (
          <p className="rounded-ctl bg-note px-3.5 py-2.5 font-bold">{t("gifts.empty")}</p>
        )}
      </div>
    </div>
  );
}

export default withMessages(["gifts"], GiftFinderPage);
