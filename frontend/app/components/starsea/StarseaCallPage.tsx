import type { ReactNode } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { PageMessages } from "@/app/components/shell/PageMessages";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { SharePage } from "@/app/components/share/SharePage";
import { StarseaCallJump } from "@/app/components/starsea/StarseaCallJump";
import { StarseaCallTracker } from "@/app/components/tools/StarseaCallTracker";
import type { PoolPick } from "@/app/components/tools/StarseaCallPicker";
import { SECTION_CLASS } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { listEntities } from "@/lib/api";
import { BANNER_GUIDE_SLUG, officialBanner } from "@/lib/banners";
import { getStarseaCallData } from "@/lib/calculator-data";
import { loadTable } from "@/lib/data-blocks";
import { sectionTitleKey } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { absoluteUrl, GAME_NAME, jsonLd, localePath } from "@/lib/seo";
import { POOLS_TABLE } from "@/lib/starsea-call";

const SEGMENT = "starsea-call";

async function Frame({ children }: { children: ReactNode }) {
  const t = await getTranslations();
  return (
    <>
      <PageBand
        tone={SECTION_CLASS[SEGMENT]}
        title={t(sectionTitleKey(SEGMENT))}
        lead={t("browse.directories.starsea-call.intro")}
        actions={<SharePage title={t(sectionTitleKey(SEGMENT))} />}
      />
      <StarseaCallJump />
      <PageBody className="gap-6 pt-5 sm:pt-6">{children}</PageBody>
    </>
  );
}

export function StarseaCallShell() {
  return (
    <Frame>
      <div aria-hidden className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <div className="h-[1.7rem]" />
          <div className="flex w-max gap-2 overflow-hidden lg:w-full">
            {Array.from({ length: 6 }, (_, at) => (
              <div key={at} className="aspect-video w-44 flex-none rounded-ctl bg-panel motion-safe:animate-pulse lg:min-w-0 lg:flex-1" />
            ))}
          </div>
        </div>
        <div className="grid gap-4 lg:grid-cols-[5fr_7fr] lg:gap-6">
          <div className="panel min-h-[30rem] motion-safe:animate-pulse" />
          <div className="panel min-h-[30rem] motion-safe:animate-pulse max-lg:hidden" />
        </div>
      </div>
    </Frame>
  );
}

export async function StarseaCallContent() {
  const locale = (await getLocale()) as Locale;
  const [t, { pools, costs, banners }, entities, table] = await Promise.all([
    getTranslations(),
    getStarseaCallData(locale),
    listEntities("banner"),
    loadTable(POOLS_TABLE, locale),
  ]);
  const picks: PoolPick[] = pools.flatMap((pool) => {
    const banner = entities.find((entity) =>
      entity.tables.some((pick) => pick.table === POOLS_TABLE && pick.section === pool.anchor),
    );
    if (!banner) return [];
    const name = localize(banner.name, locale);
    const end = officialBanner({
      englishName: banner.name.eng ?? name,
      name,
      href: `/${SEGMENT}/${banner.slug}`,
      schedule: banner.schedule,
    });
    return [{ poolId: pool.id, slug: banner.slug, name, icon: banner.icon ?? null, end }];
  });
  const url = absoluteUrl(localePath(`/${SEGMENT}`, locale));
  const listed = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": url,
    url,
    name: `${t(sectionTitleKey(SEGMENT))} - ${GAME_NAME}`,
    description: t("browse.directories.starsea-call.intro"),
    isPartOf: { "@type": "WebSite", name: t("site.name"), url: absoluteUrl("/") },
    about: { "@type": "VideoGame", name: GAME_NAME, publisher: "HoYoverse" },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: picks.length,
      itemListElement: picks.map((pick, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: absoluteUrl(localePath(`/${SEGMENT}/${pick.slug}`, locale)),
      })),
    },
  };
  const info = (
    <>
      <p className="mb-2">{t("starseaCall.lead")}</p>
      {table?.intro && <p className="mb-2">{table.intro}</p>}
      <p>
        <Link href={`/guides/${BANNER_GUIDE_SLUG}`} className="link tap font-extrabold">
          {t("starseaCall.guideLink")}
        </Link>
      </p>
    </>
  );
  return (
    <Frame>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(listed) }} />
      <PageMessages names={["starseaCall"]}>
        <StarseaCallTracker pools={pools} costs={costs} banners={banners} picks={picks} info={info} />
      </PageMessages>
    </Frame>
  );
}
