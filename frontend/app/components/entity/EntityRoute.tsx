import { INLINE_CONTENT } from "@/lib/inline-content";
import { ContentBoundary } from "@/app/components/server/ContentBoundary";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import type { Locale } from "@/i18n/locales";
import { cn } from "@/lib/cn";
import { isCrop } from "@/lib/crops";
import { entityPath, sectionTitleKey, entitySegment } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { absoluteUrl, GAME_NAME, jsonLd, localePath } from "@/lib/seo";
import { fullIcon } from "@/lib/site";
import type { Entity } from "@/types/game-data";
import { PageMessages } from "@/app/components/shell/PageMessages";
import { EntityView } from "./EntityView";
import { entityDescription } from "./metadata";

function Bar({ className }: { className: string }) {
  return <div className={cn("rounded-ctl bg-panel-edge", className)} />;
}

export function EntityDetailSkeleton() {
  return (
    <div aria-hidden className="min-h-svh motion-safe:animate-pulse">
      <div className="band-night">
        <div className="container-page pt-6 pb-8">
          <div className="h-10 w-64 max-w-full rounded-ctl bg-night-2 sm:h-12" />
          <div className="mt-3 h-6 w-40 rounded-ctl bg-night-2" />
        </div>
      </div>
      <div className="container-page grid gap-x-7 gap-y-4 pt-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-col gap-2.5">
            {["w-full", "w-11/12", "w-2/3"].map((width) => (
              <Bar key={width} className={cn("h-5", width)} />
            ))}
          </div>
          <div className="mt-6 h-40 rounded-ctl bg-panel" />
        </div>
        <div className="h-80 rounded-panel bg-panel max-lg:order-first max-lg:h-56" />
      </div>
    </div>
  );
}

async function Resolved({ lookup }: { lookup: Promise<Entity | null> }) {
  const entity = await lookup;
  if (!entity) notFound();
  return (
    <>
      <Breadcrumbs entity={entity} />
      <EntityView entity={entity} />
    </>
  );
}

async function Breadcrumbs({ entity }: { entity: Entity }) {
  const [locale, t] = await Promise.all([getLocale() as Promise<Locale>, getTranslations()]);
  const segment = entitySegment(entity);
  const trail = [
    { name: t("seo.home"), href: "/" },
    { name: t(sectionTitleKey(segment)), href: `/${segment}` },
    { name: localize(entity.name, locale), href: entityPath(entity) },
  ];
  const name = localize(entity.name, locale);
  const url = absoluteUrl(localePath(entityPath(entity), locale));
  const image = fullIcon(entity.icon);
  const names = Object.values(entity.name).filter((other) => other && other !== name);
  const description = await entityDescription(entity, locale);
  const game = { "@type": "VideoGame", name: GAME_NAME, publisher: "HoYoverse" };
  const data = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: trail.map((item, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: item.name,
        item: absoluteUrl(localePath(item.href, locale)),
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      "@id": url,
      url,
      name,
      ...(description ? { description } : {}),
      ...(image ? { primaryImageOfPage: { "@type": "ImageObject", url: image } } : {}),
      isPartOf: { "@type": "WebSite", name: t("site.name"), url: absoluteUrl("/") },
      about: game,
      mainEntity: {
        "@type": "Thing",
        name,
        ...(names.length > 0 ? { alternateName: names } : {}),
        ...(description ? { description } : {}),
        ...(image ? { image } : {}),
        url,
        additionalType: t(`kinds.${isCrop(entity) ? "crop" : entity.kind}`),
        subjectOf: game,
      },
    },
  ];
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(data) }} />;
}

export function EntityRoute({ lookup }: { lookup: Promise<Entity | null> }) {
  return (
    <PageMessages names={["catchRecords", "cookList", "craftPlan", "detail", "isletChests", "oreCalculator", "studio"]}>
      <ContentBoundary inline={INLINE_CONTENT} fallback={<EntityDetailSkeleton />}>
        <Resolved lookup={lookup} />
      </ContentBoundary>
    </PageMessages>
  );
}
