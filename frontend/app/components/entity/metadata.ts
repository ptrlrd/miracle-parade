import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import type { Locale } from "@/i18n/locales";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { alternatesFor, entityShare, GAME_NAME, localePath } from "@/lib/seo";
import type { Entity } from "@/types/game-data";

export async function entityMetadata(entity: Entity | null): Promise<Metadata> {
  if (!entity) return {};
  const [locale, t] = await Promise.all([getLocale(), getTranslations()]);
  const name = localize(entity.name, locale);
  const kind =
    entity.kind === "critter" ? t(`critterCategory.${entity.category}`) : t(`kinds.${entity.kind}`);
  const price = "sellPrice" in entity ? entity.sellPrice.value : null;
  const written = localize(entity.description, locale);
  const description = [
    t("seo.entity", { name, kind, game: GAME_NAME }),
    ...(written ? [written] : [price ? t("seo.sells", { price }) : "", t("seo.more")]),
  ]
    .filter(Boolean)
    .join(" ");
  const href = entityHref(entity);
  const share = entityShare(entity.icon, name);
  return {
    title: `${name} (${kind}) - ${GAME_NAME}`,
    description,
    alternates: alternatesFor(href, locale as Locale),
    openGraph: {
      title: `${name} (${kind}) - ${GAME_NAME} | ${t("site.name")}`,
      description,
      url: localePath(href, locale as Locale),
      images: share.images,
    },
    twitter: { card: share.card },
  };
}
