import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { GiftFinder } from "@/app/components/tools/GiftFinder";
import { buttonClasses } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { listEntities } from "@/lib/api";
import { cn } from "@/lib/cn";
import { entityHref } from "@/lib/entity-links";
import { loadGiftNeighbors } from "@/lib/gift-neighbors";
import { GIFT_PLAN_HREF } from "@/lib/gift-plan";
import type { GiftCarrier } from "@/lib/gift-tastes";
import { localize } from "@/lib/localize";
import { artSource } from "@/lib/placeholder-art";
import { pageMetadata } from "@/lib/seo";
import { carriedTags, tagsOf } from "@/lib/tags";
import { tagPool } from "@/lib/taste-chips";
import { PageData } from "@/app/components/server/PageData";
import { SharePage } from "@/app/components/share/SharePage";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("gifts");
  return pageMetadata("/tools/gifts", { title: t("pageTitle"), description: t("lead") });
}

async function GiftFinderPage() {
  const [locale, t, list, pool] = await Promise.all([
    getLocale() as Promise<Locale>,
    getTranslations(),
    listEntities("neighbor"),
    tagPool(),
  ]);
  const { clothing, furniture } = pool;
  const neighbors = await loadGiftNeighbors(locale, pool);
  const wanted = new Set(list.flatMap((neighbor) => [...tagsOf(neighbor.likedTags), ...tagsOf(neighbor.dislikedTags)]));
  const carriers: GiftCarrier[] = [...clothing, ...furniture].flatMap((entity) => {
    const tags = carriedTags(entity).filter((id) => wanted.has(id));
    return tags.length > 0 || list.some((n) => [...n.lovedGifts, ...n.likedGifts, ...(n.dislikedGifts ?? [])].some((ref) => ref.id === entity.id))
      ? [{ key: entity.id, name: localize(entity.name, locale), href: entityHref(entity), art: artSource(entity), tags }]
      : [];
  });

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
      <PageBody tight>
        <Link href={GIFT_PLAN_HREF} className={cn(buttonClasses({ variant: "secondary", size: "compact" }), "self-start")}>
          {t("giftPlan.open")}
        </Link>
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
