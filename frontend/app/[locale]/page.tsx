import type { Metadata } from "next";
import type { ReactNode } from "react";
import {
  Cake,
  Clock,
  Gift,
  History,
  Snowflake,
  Sparkles,
  Store,
} from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import DailyReset from "@/app/components/home/DailyReset";
import {
  BROWSE_PHONE_SHOWN,
  homeCard,
  phoneExtra,
  tabletExtra,
  todayCard,
  TOOLS_PHONE_SHOWN,
  TOOLS_TABLET_SHOWN,
  TOOLS_WIDE_SHOWN,
  wideExtra,
} from "@/app/components/home/home-styles";
import { ShowMoreGrid } from "@/app/components/home/ShowMoreGrid";
import MarketMini from "@/app/components/home/MarketMini";
import NextBirthday from "@/app/components/home/NextBirthday";
import OngoingBanners from "@/app/components/home/OngoingBanners";
import { PeopleTabs } from "@/app/components/home/PeopleTabs";
import TodayCard from "@/app/components/home/TodayCard";
import { TodayRow } from "@/app/components/home/TodayRow";
import type { TodayNeighbor } from "@/app/components/home/today";
import SearchTrigger from "@/app/components/search/SearchTrigger";
import { ChangeList, Icon } from "@/app/components/shell";
import SiteChangeList from "@/app/components/shell/SiteChangeList";
import { COMMUNITY_NAV, DATABASE_NAV } from "@/app/components/shell/nav";
import { SectionArt } from "@/app/components/shell/SectionArt";
import { IconTile, LeafHeading } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { MOBAI_ICON_URL, SEASON_GUIDE } from "@/lib/site";
import { TOOL_LINKS } from "@/lib/tool-links";
import {
  getGuide,
  listCommunitySections,
  listEntities,
  listGallery,
  listSiteChanges,
  listUpdates,
  resolveRefs,
} from "@/lib/api";
import {
  entityHref,
  ROUTE_SEGMENTS,
  type RouteSegment,
} from "@/lib/entity-links";
import { cn } from "@/lib/cn";
import { communitySectionHref } from "@/lib/community";
import { localize } from "@/lib/localize";
import { getTodayEntries } from "@/lib/today-entries";
import { artSource } from "@/lib/placeholder-art";
import { BANNER_GUIDE_SLUG, linkBanners, parseBanners, withOfficialDates } from "@/lib/banners";
import {
  readRedeemTable,
  REDEEM_GUIDE_SLUG,
  REDEEM_TABLE,
  redeemCodes,
  redeemUrl,
  usableCodes,
} from "@/lib/redeem-codes";
import { getDataTable } from "@/lib/data-tables";
import { today } from "@/lib/today";
import { alternatesFor, shareMeta } from "@/lib/seo";
import type { Locale } from "@/i18n/locales";
import type { Entity } from "@/types/game-data";
import { MARKET_PATH } from "@/lib/market-board";

export async function generateMetadata(): Promise<Metadata> {
  const [locale, t] = await Promise.all([
    getLocale() as Promise<Locale>,
    getTranslations("site"),
  ]);
  return {
    alternates: alternatesFor("/", locale),
    openGraph: shareMeta(locale, {
      title: `${t("homeTitle")} | ${t("name")}`,
      description: t("description"),
      href: "/",
    }),
  };
}

const RECENT_UPDATES = 4;
const RECENT_CHANGES = 5;
const PEOPLE_SHOWN = 12;
const PHONE_CODES = 3;
const DESK_POOLS = 4;
const TOOL_TILES = [
  "bg-tile-blue",
  "bg-tile-plum",
  "bg-tile-green",
  "bg-tile-coral",
  "bg-tile-pink",
  "bg-tile-yellow",
] as const;
const TOOLS_FIRST = ["dailies", "flowers", "gifts", "discord", "catch", "studio", "planner", "neighborPlanner"];
const HOME_TOOLS = [
  ...TOOLS_FIRST.flatMap((key) => TOOL_LINKS.filter((tool) => tool.key === key)),
  ...TOOL_LINKS.filter((tool) => !TOOLS_FIRST.includes(tool.key)),
].map((tool, at) => ({ ...tool, tile: TOOL_TILES[at % TOOL_TILES.length] }));

const appGrid =
  "grid grid-cols-4 gap-x-3 gap-y-[1.1rem] sm:grid-cols-6 sm:gap-y-6 lg:grid-cols-8";
const appArt = "size-[4.5rem] rounded-[1.25rem] shadow-[0_5px_0_var(--edge)]";
const appLink =
  "group/app flex min-w-0 flex-col items-center gap-2 rounded-ctl text-center text-ink";
const appLabel =
  "line-clamp-2 max-w-full text-micro leading-[1.2] font-extrabold break-words group-hover/app:underline sm:text-small sm:leading-[1.15]";

function SkyLabel({ id, className, children }: { id: string; className?: string; children: ReactNode }) {
  return (
    <h2
      id={id}
      className={cn(
        "px-1 font-display text-base font-extrabold tracking-[0.02em] text-muted uppercase",
        className,
      )}
    >
      {children}
    </h2>
  );
}

function SeeAll({ full, short }: { full: string; short: string }) {
  return (
    <>
      <span className="sm:hidden">{short}</span>
      <span className="max-sm:hidden">{full}</span>
    </>
  );
}

function PeopleGrid({ people, locale }: { people: Entity[]; locale: Locale }) {
  return (
    <ul className="grid grid-cols-4 gap-x-2.5 gap-y-3 sm:grid-cols-6">
      {people.slice(0, PEOPLE_SHOWN).map((person) => (
        <li key={person.id} className="min-w-0">
          <Link
            href={entityHref(person)}
            className="group/folk block rounded-ctl text-center text-fine font-extrabold text-ink"
          >
            <IconTile entity={artSource(person)} size="fill" className="mb-1" />
            <span className="block truncate group-hover/folk:underline">
              {localize(person.name, locale)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function ArrowLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="link inline-flex min-h-8 items-center gap-1">
      {children}
      <Icon name="arrow" className="size-3.5" />
    </Link>
  );
}

export default async function HomePage() {
  const [locale, t] = await Promise.all([getLocale(), getTranslations()]);
  const [
    everyone,
    gallery,
    furniture,
    clothing,
    recipes,
    planetoids,
    currencies,
    shops,
    callPools,
    furnitureSets,
    outfitSets,
    items,
    islets,
    updates,
  ] = await Promise.all([
    listEntities("neighbor"),
    listGallery(),
    listEntities("furniture"),
    listEntities("clothing"),
    listEntities("recipe"),
    listEntities("planetoid"),
    listEntities("currency"),
    listEntities("shop"),
    listEntities("banner"),
    listEntities("furniture-set"),
    listEntities("outfit-set"),
    listEntities("item"),
    listEntities("islet"),
    listUpdates({ limit: RECENT_UPDATES }),
  ]);
  const [codeGuide, bannerGuide, siteChanges, seasonGuide] = await Promise.all([
    getGuide(REDEEM_GUIDE_SLUG),
    getGuide(BANNER_GUIDE_SLUG),
    listSiteChanges(),
    SEASON_GUIDE ? getGuide(SEASON_GUIDE) : null,
  ]);
  const seasonName = seasonGuide ? localize(seasonGuide.name, locale as Locale).split(":")[0] : "";
  const communitySections = await listCommunitySections();
  const pools = (await listEntities("banner")).map((pool) => ({
    englishName: localize(pool.name, "eng"),
    name: localize(pool.name, locale as Locale),
    href: `/starsea-call/${pool.slug}`,
    image: pool.icon,
    schedule: pool.schedule,
  }));
  const banners = withOfficialDates(
    linkBanners(parseBanners(bannerGuide?.notes?.eng ?? ""), pools),
    pools,
  );
  const listed = usableCodes(
    readRedeemTable(await getDataTable(REDEEM_TABLE)),
    Date.parse(`${await today()}T00:00:00Z`),
  ).map((code) => code.code);
  const codes = listed.length > 0 ? listed : redeemCodes(codeGuide?.notes?.eng ?? "");

  const entries = await getTodayEntries(locale as Locale);

  const neighbors = everyone.filter((person) => person.role !== "npc");
  const npcs = everyone.filter((person) => person.role === "npc");

  const birthdayNeighbors: TodayNeighbor[] = (
    await Promise.all(
      everyone.map(async (neighbor) =>
        neighbor.birthday.value
          ? {
              art: artSource(neighbor),
              slug: neighbor.slug,
              name: localize(neighbor.name, locale),
              birthday: neighbor.birthday.value,
              loves: (await resolveRefs(neighbor.lovedGifts)).map((gift) => ({
                name: localize(gift.name, locale),
                href: entityHref(gift),
              })),
            }
          : null,
      ),
    )
  ).filter((neighbor) => neighbor !== null);

  const bySegment: Record<RouteSegment, Entity[]> = {
    neighbors,
    npcs,
    gallery,
    furniture,
    clothing,
    recipes,
    starsea: planetoids,
    currencies,
    shops,
    "starsea-call": callPools,
    "furniture-sets": furnitureSets,
    "outfit-sets": outfitSets,
    items,
    islets,
  };
  const everything = ROUTE_SEGMENTS.flatMap((segment) => bySegment[segment]);
  const figure = (chunks: ReactNode) => (
    <b className="mr-1 font-display text-subhead font-extrabold text-ink tabular-nums max-sm:mr-0.5 max-sm:text-micro">
      {chunks}
    </b>
  );
  const stats = [
    t.rich("home.statArticles", { count: everything.length, n: figure }),
    t.rich("home.statNeighbors", { count: neighbors.length, n: figure }),
    t.rich("home.statGallery", { count: gallery.length, n: figure }),
    t.rich("home.statPlanetoids", { count: planetoids.length, n: figure }),
  ];

  const browseItems = [
    ...DATABASE_NAV.map(({ key: segment }) => ({
      key: segment,
      href: `/${segment}`,
      label: t(`nav.${segment}`),
      art: segment,
    })),
    ...COMMUNITY_NAV.map((item) => ({
      key: item.key,
      href: item.href,
      label: t(`nav.${item.key}`),
      art: item.key,
    })),
    ...communitySections.map((section) => ({
      key: `community-${section.slug}`,
      href: communitySectionHref(section.slug),
      label: section.name,
      art: "community" as const,
    })),
  ];

  return (
    <div className="container-page">
      <section
        aria-labelledby="home-title"
        className="grid items-center gap-x-[1.875rem] gap-y-6 px-1 pt-7 pb-5 sm:pt-11 sm:pb-[1.875rem] lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]"
      >
        <div className="min-w-0">
          <h1 id="home-title" className="text-hero text-shadow-hero">
            {t.rich("home.heroTitle", {
              em: (chunks) => (
                <em className="text-ground-accent not-italic">{chunks}</em>
              ),
            })}
          </h1>
          <p className="mt-3 max-w-[34em] text-base text-muted max-sm:hidden sm:text-lead">
            {t("home.heroLead")}
          </p>
          <p className="mt-2 max-w-[34em] text-small text-muted max-sm:hidden">
            {t("home.trustLine")}{" "}
            <Link href="/about#about-honest" className="link">
              {t("home.trustLink")}
            </Link>
          </p>
          {seasonGuide && (
            <p className="mt-3">
              <Link
                href={`/guides/${seasonGuide.slug}`}
                className="inline-flex min-h-10 max-w-full items-center gap-2 text-base font-bold text-ground-accent underline decoration-2 underline-offset-4 hover:no-underline"
              >
                <Snowflake aria-hidden className="size-4 flex-none" strokeWidth={2.4} />
                <span className="font-extrabold">{t("home.seasonNow")}</span>
                <span className="min-w-0 truncate">{seasonName}</span>
              </Link>
            </p>
          )}
          <SearchTrigger variant="hero" className="mt-5" />
          <ul className="mt-[1.125rem] flex flex-wrap gap-x-[1.375rem] gap-y-1 text-small text-muted max-sm:mt-2.5 max-sm:flex-nowrap max-sm:gap-x-1 max-sm:overflow-hidden max-sm:tracking-tight max-sm:text-micro max-sm:whitespace-nowrap">
            {stats.map((stat, index) => (
              <li
                key={index}
                className="max-sm:not-first:before:mr-1 max-sm:not-first:before:content-['·']"
              >
                {stat}
              </li>
            ))}
          </ul>
        </div>
        <div className="min-w-0 max-lg:hidden">
          <TodayCard entries={entries} />
        </div>
      </section>

      <div className="flex flex-col gap-4 pb-8 lg:gap-7">
        <section aria-labelledby="home-today" className="flex min-w-0 flex-col gap-4">
          <SkyLabel id="home-today" className="lg:sr-only">
            {t("home.labelToday")}
          </SkyLabel>
          <TodayRow cards={3 + (banners.length > 0 ? 1 : 0) + (codes.length > 0 ? 1 : 0)}>
            <div className="max-lg:contents lg:flex lg:min-w-0 lg:flex-col lg:gap-5">
              <section
                data-today-card
                aria-labelledby="home-reset"
                className={cn(todayCard, "lg:flex-1")}
              >
                <LeafHeading
                  id="home-reset"
                  title={t("home.resetTitle")}
                  tone="starsea"
                  icon={Clock}
                  className="mb-0"
                />
                <DailyReset />
              </section>
              <section
                data-today-card
                aria-labelledby="home-birthday"
                className={cn(todayCard, "lg:flex-1")}
              >
                <LeafHeading
                  id="home-birthday"
                  title={t("home.birthdayTitle")}
                  tone="action"
                  icon={Cake}
                  className="mb-0"
                />
                <NextBirthday neighbors={birthdayNeighbors} />
              </section>
            </div>

            {banners.length > 0 && (
              <section data-today-card aria-labelledby="home-banners" className={todayCard}>
                <LeafHeading
                  id="home-banners"
                  title={t("home.bannersTitle")}
                  tone="neighbors"
                  icon={Sparkles}
                  className="mb-0 whitespace-nowrap"
                  action={
                    <span className="max-lg:hidden">
                      <ArrowLink href={`/guides/${BANNER_GUIDE_SLUG}`}>
                        {t("home.bannersMore")}
                      </ArrowLink>
                    </span>
                  }
                />
                <OngoingBanners banners={banners} limit={DESK_POOLS} phoneLimit={1} />
                <p className="mt-auto self-end text-small lg:hidden">
                  <ArrowLink href={`/guides/${BANNER_GUIDE_SLUG}`}>{t("home.bannersMore")}</ArrowLink>
                </p>
              </section>
            )}

            {codes.length > 0 && (
              <section data-today-card aria-labelledby="home-codes" className={todayCard}>
                <LeafHeading
                  id="home-codes"
                  title={t("home.codesTitle")}
                  tone="action"
                  icon={Gift}
                  count={codes.length}
                  className="mb-0"
                />
                <p className="text-fine text-muted max-lg:hidden">{t("home.codesLead")}</p>
                <ul className="flex flex-wrap gap-1.5">
                  {codes.map((code, at) => (
                    <li key={code} className={cn(at >= PHONE_CODES && "max-lg:hidden")}>
                      <a
                        href={redeemUrl(code, locale as Locale)}
                        target="_blank"
                        rel="noopener nofollow"
                        className="inline-flex min-h-9 items-center rounded-full border-2 border-line bg-chip px-3 font-mono text-fine font-bold tracking-wide text-ink transition-colors duration-150 hover:border-line-strong"
                      >
                        {code}
                      </a>
                    </li>
                  ))}
                </ul>
                <p className="mt-auto self-end text-small">
                  <ArrowLink href={`/guides/${REDEEM_GUIDE_SLUG}`}>{t("home.learnMore")}</ArrowLink>
                </p>
              </section>
            )}

            <section
              data-today-card
              aria-labelledby="home-market-mini"
              className={cn(todayCard, "lg:hidden")}
            >
              <LeafHeading
                id="home-market-mini"
                title={t("home.marketTitle")}
                tone="recipes"
                icon={Store}
                className="mb-0"
              />
              <MarketMini />
              <p className="mt-auto self-end text-small">
                <ArrowLink href={MARKET_PATH}>{t("home.marketMore")}</ArrowLink>
              </p>
            </section>
          </TodayRow>
        </section>

        <hr className="mx-4 h-px border-0 bg-rule lg:hidden" />

        <section aria-labelledby="home-browse" className="lg:mt-5">
          <SkyLabel id="home-browse" className="mb-4">
            {t("home.labelBrowse")}
          </SkyLabel>
          <ShowMoreGrid
            id="home-browse-list"
            total={browseItems.length}
            shown={BROWSE_PHONE_SHOWN}
            more={t("home.showAll", { count: browseItems.length })}
            className={appGrid}
          >
            {browseItems.map((item, at) => (
              <li key={item.key} className={cn("min-w-0", at >= BROWSE_PHONE_SHOWN && phoneExtra)}>
                <Link href={item.href} className={appLink}>
                  <SectionArt
                    section={item.art}
                    className={cn(appArt, "motion-safe:transition-transform motion-safe:duration-150 group-hover/app:-translate-y-0.5")}
                  />
                  <span className={appLabel}>{item.label}</span>
                </Link>
              </li>
            ))}
          </ShowMoreGrid>
        </section>

        <section aria-labelledby="home-tools" className="max-lg:mt-4 lg:mt-5">
          <SkyLabel id="home-tools" className="mb-4">
            {t("nav.tools")}
          </SkyLabel>
          <ShowMoreGrid
            id="home-tools-list"
            total={HOME_TOOLS.length}
            shown={TOOLS_PHONE_SHOWN}
            more={t("home.showAllTools", { count: HOME_TOOLS.length })}
            everywhere
            className={appGrid}
          >
            {HOME_TOOLS.map((tool, at) => (
              <li
                key={tool.key}
                className={cn(
                  "min-w-0",
                  at >= TOOLS_PHONE_SHOWN && phoneExtra,
                  at >= TOOLS_TABLET_SHOWN && tabletExtra,
                  at >= TOOLS_WIDE_SHOWN && wideExtra,
                )}
              >
                <Link href={tool.href} className={appLink}>
                  <span
                    className={cn(
                      appArt,
                      tool.tile,
                      "on-sheet flex flex-none items-center justify-center text-ink motion-safe:transition-transform motion-safe:duration-150 group-hover/app:-translate-y-0.5",
                    )}
                  >
                    {tool.key === "discord" ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={MOBAI_ICON_URL}
                        alt=""
                        width={100}
                        height={100}
                        loading="lazy"
                        decoding="async"
                        className="size-14 object-contain"
                      />
                    ) : (
                      <tool.icon aria-hidden className="size-8" strokeWidth={2} />
                    )}
                  </span>
                  <span className={appLabel}>{t(`toolsPage.items.${tool.key}.title`)}</span>
                </Link>
              </li>
            ))}
          </ShowMoreGrid>
        </section>

        <div className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <section aria-label={t("home.peopleTabs")} className={homeCard}>
            <PeopleTabs
              label={t("home.peopleTabs")}
              tabs={[
                {
                  key: "neighbors",
                  label: t("nav.neighbors"),
                  count: neighbors.length,
                  more: (
                    <ArrowLink href="/neighbors">
                      <SeeAll full={t("home.neighborsAll", { count: neighbors.length })} short={t("home.seeAll")} />
                    </ArrowLink>
                  ),
                  panel: <PeopleGrid people={neighbors} locale={locale as Locale} />,
                },
                ...(npcs.length > 0
                  ? [
                      {
                        key: "npcs",
                        label: t("nav.npcs"),
                        count: npcs.length,
                        more: (
                          <ArrowLink href="/npcs">
                            <SeeAll full={t("home.npcsAll", { count: npcs.length })} short={t("home.seeAll")} />
                          </ArrowLink>
                        ),
                        panel: <PeopleGrid people={npcs} locale={locale as Locale} />,
                      },
                    ]
                  : []),
              ]}
            />
          </section>

          <section aria-labelledby="home-updates" className={homeCard}>
            <LeafHeading
              id="home-updates"
              title={t("home.updatesTitle")}
              tone="starsea"
              icon={History}
              className="mb-0"
              action={
                <ArrowLink href="/changelog">
                  <SeeAll full={t("home.allChanges")} short={t("home.seeAll")} />
                </ArrowLink>
              }
            />
            {siteChanges.length > 0 ? (
              <SiteChangeList changes={siteChanges.slice(0, RECENT_CHANGES)} clamp />
            ) : updates.length > 0 ? (
              <ChangeList updates={updates} />
            ) : (
              <p className="text-muted">{t("home.updatesEmpty")}</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
