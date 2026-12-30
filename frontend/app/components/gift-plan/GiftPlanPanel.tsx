import { ContentBoundary } from "@/app/components/server/ContentBoundary";
import { unstable_rethrow } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import type { Locale } from "@/i18n/locales";
import { loadGiftNeighbors } from "@/lib/gift-neighbors";
import type { PlanNeighbor } from "@/lib/gift-plan";
import { GiftPlan } from "./GiftPlan";

async function playable(locale: Locale): Promise<PlanNeighbor[] | null> {
  try {
    const neighbors = (await loadGiftNeighbors(locale)).filter((neighbor) => neighbor.giftable);
    return neighbors.length > 0 ? neighbors : null;
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}

async function LoadedPlan() {
  const [locale, t] = await Promise.all([getLocale() as Promise<Locale>, getTranslations()]);
  const neighbors = await playable(locale);
  return (
    <GiftPlan
      neighbors={neighbors}
      labels={{
        tastes: {
          loves: t.raw("detail.gameInfo.loves") as string,
          likes: t.raw("detail.gameInfo.likes") as string,
          dislikes: t.raw("detail.gameInfo.dislikes") as string,
          furniture: t("kinds.furniture"),
          clothing: t("kinds.clothing"),
        },
        noGifts: t("detail.noGifts"),
        resetsIn: t("daily.resetsIn"),
        signIn: t("daily.signIn"),
      }}
    />
  );
}

export function GiftPlanPanel() {
  return (
    <ContentBoundary fallback={<div aria-hidden className="min-h-svh rounded-ctl bg-panel motion-safe:animate-pulse" />}>
      <LoadedPlan />
    </ContentBoundary>
  );
}
