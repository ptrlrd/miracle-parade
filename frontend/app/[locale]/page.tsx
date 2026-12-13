import type { Metadata } from "next";
import type { ReactNode } from "react";
import {
  Bot,
  Cake,
  Clock,
  Compass,
  CookingPot,
  Fish,
  Gift,
  HeartHandshake,
  History,
  House,
  ListChecks,
  PackageSearch,
  Shirt,
  Snowflake,
  Sparkles,
  Wrench,
} from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import DailyReset from "@/app/components/home/DailyReset";
import { FoundNote } from "@/app/components/home/FoundNote";
import NextBirthday from "@/app/components/home/NextBirthday";
import OngoingBanners from "@/app/components/home/OngoingBanners";
import TodayCard from "@/app/components/home/TodayCard";
import type { TodayNeighbor } from "@/app/components/home/today";
import SearchTrigger from "@/app/components/search/SearchTrigger";
import { ChangeList, Icon } from "@/app/components/shell";
import SiteChangeList from "@/app/components/shell/SiteChangeList";
import { COMMUNITY_NAV, DATABASE_NAV, isNew } from "@/app/components/shell/nav";
import { NewBadge } from "@/app/components/shell/NewBadge";
import { SectionArt } from "@/app/components/shell/SectionArt";
import { IconTile, LeafHeading, SectionMark } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { MOBAI_ICON_URL, SEASON_GUIDE } from "@/lib/site";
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
const NEIGHBOR_ROW = 8;
const NEIGHBOR_STRIP = 18;
const HOME_TOOLS = [
  { href: "/tools/outfit-studio", key: "studio", icon: Shirt, tone: "clothing" },
  { href: "/tools/house-planner", key: "planner", icon: House, tone: "furniture" },
  { href: "/tools/catch-now", key: "catch", icon: Fish, tone: "gallery" },
  { href: "/tools/item-finder", key: "finder", icon: PackageSearch, tone: "recipes" },
  { href: "/tools/gifts", key: "gifts", icon: Gift, tone: "neighbors" },
  { href: "/dailies", key: "dailies", icon: ListChecks, tone: "action" },
  { href: "/tools/recipe-finder", key: "recipeFinder", icon: CookingPot, tone: "recipes" },
  { href: "/tools/discord-bot", key: "discord", icon: Bot, tone: "starsea" },
] as const;

function hasUnknown(entity: Entity): boolean {
  return Object.values(entity).some(
    (field) =>
      typeof field === "object" &&
      field !== null &&
      !Array.isArray(field) &&
      "value" in field &&
      field.value === null,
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
  const unknownPages = everything.filter(hasUnknown).length;
  const figure = (chunks: ReactNode) => (
    <b className="mr-1 font-display text-subhead font-extrabold text-ink tabular-nums">
      {chunks}
    </b>
  );
  const stats = [
    t.rich("home.statArticles", { count: everything.length, n: figure }),
    t.rich("home.statNeighbors", { count: neighbors.length, n: figure }),
    t.rich("home.statGallery", { count: gallery.length, n: figure }),
    t.rich("home.statPlanetoids", { count: planetoids.length, n: figure }),
  ];

  const tile =
    "tile tile-lift flex h-full flex-col items-start gap-2 p-3 text-ink sm:flex-row sm:items-center sm:gap-3 sm:p-3.5";
  const tileName =
    "block font-display text-lead leading-[1.1] font-extrabold sm:text-subhead";
  const tileNote = "mt-0.5 block text-fine text-muted";

  return (
    <div className="container-page">
      <section
        aria-labelledby="home-title"
        className="grid items-center gap-x-[1.875rem] gap-y-6 px-1 pt-7 pb-6 sm:pt-11 sm:pb-[1.875rem] lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]"
      >
        <div className="min-w-0">
          <h1 id="home-title" className="text-hero text-shadow-hero">
            {t.rich("home.heroTitle", {
              em: (chunks) => (
                <em className="text-ground-accent not-italic">{chunks}</em>
              ),
            })}
          </h1>
          <p className="mt-3 max-w-[34em] text-base text-muted sm:text-lead">
            {t("home.heroLead")}
          </p>
          <p className="mt-2 max-w-[34em] text-small text-muted">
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
          <ul className="mt-[1.125rem] flex flex-wrap gap-x-[1.375rem] gap-y-1 text-small text-muted">
            {stats.map((stat, index) => (
              <li key={index}>{stat}</li>
            ))}
          </ul>
        </div>
        <TodayCard entries={entries} />
      </section>

      <div className="sheet p-3.5 sm:p-[1.625rem]">
        <section aria-labelledby="home-browse">
          <LeafHeading
            id="home-browse"
            title={t("home.browseTitle")}
            icon={Compass}
          />
          <ul className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
            {DATABASE_NAV.map(({ key: segment }) => {
              const listed = bySegment[segment];
              return (
                <li key={segment}>
                  <Link href={`/${segment}`} className={tile}>
                    <SectionArt
                      section={segment}
                      className="size-12 rounded-[0.875rem] sm:size-[3.75rem] sm:rounded-tile"
                    />
                    <span className="min-w-0">
                      <span className={tileName}>{t(`nav.${segment}`)}</span>
                      <span className={tileNote}>
                        {t("home.pages", { count: listed.length })}
                        {t.has(`home.tileBlurb.${segment}`) ? (
                          <span className="max-sm:hidden">
                            <span aria-hidden> · </span>
                            {t(`home.tileBlurb.${segment}`)}
                          </span>
                        ) : null}
                        <FoundNote segment={segment} />
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
            {COMMUNITY_NAV.map((item) => (
              <li key={item.key}>
                <Link href={item.href} className={tile}>
                  <SectionArt
                    section={item.key}
                    className="size-12 rounded-[0.875rem] sm:size-[3.75rem] sm:rounded-tile"
                  />
                  <span className="min-w-0">
                    <span className={tileName}>
                      {t(`nav.${item.key}`)}
                      {isNew(item.key) && (
                        <NewBadge label={t("nav.new")} className="ml-1.5 align-middle" />
                      )}
                    </span>
                    <span className={tileNote}>
                      {t(
                        `home.tileBlurb.${item.key as "market" | "systems" | "data" | "images" | "guides" | "tools" | "changelog"}`,
                      )}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
            {communitySections.map((section) => (
              <li key={`community-${section.slug}`}>
                <Link href={communitySectionHref(section.slug)} className={tile}>
                  <SectionArt
                    section="community"
                    className="size-12 rounded-[0.875rem] sm:size-[3.75rem] sm:rounded-tile"
                  />
                  <span className="min-w-0">
                    <span className={`${tileName} break-words`}>{section.name}</span>
                    <span className={tileNote}>
                      {t("home.pages", { count: section.count })}
                      <span className="max-sm:hidden">
                        <span aria-hidden> · </span>
                        {t("wiki.tileBlurb")}
                      </span>
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="home-tools" className="mt-[1.375rem]">
          <LeafHeading
            id="home-tools"
            title={t("nav.tools")}
            tone="action"
            icon={Wrench}
            action={
              <Link href="/tools" className="link text-small font-extrabold">
                {t("common.viewAll")}
              </Link>
            }
          />
          <ul className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3">
            {HOME_TOOLS.map((tool) => (
              <li key={tool.key}>
                <Link href={tool.href} className={tile}>
                  {tool.key === "discord" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={MOBAI_ICON_URL}
                      alt=""
                      width={100}
                      height={100}
                      loading="lazy"
                      decoding="async"
                      className="size-12 flex-none object-contain sm:size-[3.75rem]"
                    />
                  ) : (
                    <SectionMark
                      tone={tool.tone}
                      icon={tool.icon}
                      className="size-12 rounded-[0.875rem] sm:size-[3.75rem] sm:rounded-tile"
                    />
                  )}
                  <span className="min-w-0">
                    <span className={tileName}>{t(`toolsPage.items.${tool.key}.title`)}</span>
                    <span className={`${tileNote} line-clamp-2`}>
                      {t(`toolsPage.items.${tool.key}.body`)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <div className="mt-[1.375rem] grid gap-4 sm:gap-5">
          <section aria-labelledby="home-neighbors" className="panel">
            <LeafHeading
              id="home-neighbors"
              title={t("nav.neighbors")}
              tone="neighbors"
              action={
                <ArrowLink href="/neighbors">
                  {t("home.neighborsAll", { count: neighbors.length })}
                </ArrowLink>
              }
            />
            <ul className="grid grid-cols-4 gap-x-2.5 gap-y-3 sm:grid-cols-8 lg:grid-cols-9">
              {neighbors.slice(0, NEIGHBOR_STRIP).map((neighbor, at) => (
                <li
                  key={neighbor.id}
                  className={
                    at < NEIGHBOR_ROW ? "min-w-0" : "min-w-0 max-lg:hidden"
                  }
                >
                  <Link
                    href={entityHref(neighbor)}
                    className="group/folk block rounded-ctl text-center text-fine font-extrabold text-ink"
                  >
                    <IconTile
                      entity={artSource(neighbor)}
                      size="fill"
                      className="mb-1"
                    />
                    <span className="block truncate group-hover/folk:underline">
                      {localize(neighbor.name, locale)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          {npcs.length > 0 && (
            <section aria-labelledby="home-npcs" className="panel">
              <LeafHeading
                id="home-npcs"
                title={t("nav.npcs")}
                tone="neighbors"
                action={
                  <ArrowLink href="/npcs">
                    {t("home.npcsAll", { count: npcs.length })}
                  </ArrowLink>
                }
              />
              <ul className="grid grid-cols-4 gap-x-2.5 gap-y-3 sm:grid-cols-8 lg:grid-cols-9">
                {npcs.slice(0, NEIGHBOR_STRIP).map((neighbor, at) => (
                  <li
                    key={neighbor.id}
                    className={
                      at < NEIGHBOR_ROW ? "min-w-0" : "min-w-0 max-lg:hidden"
                    }
                  >
                    <Link
                      href={entityHref(neighbor)}
                      className="group/folk block rounded-ctl text-center text-fine font-extrabold text-ink"
                    >
                      <IconTile
                        entity={artSource(neighbor)}
                        size="fill"
                        className="mb-1"
                      />
                      <span className="block truncate group-hover/folk:underline">
                        {localize(neighbor.name, locale)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="grid gap-4 sm:gap-5 lg:grid-cols-3">
            <div className="grid content-start gap-4 sm:gap-5">
              <section aria-labelledby="home-reset" className="panel">
                <LeafHeading
                  id="home-reset"
                  title={t("home.resetTitle")}
                  tone="starsea"
                  icon={Clock}
                />
                <DailyReset />
              </section>

              <section aria-labelledby="home-birthday" className="panel">
                <LeafHeading
                  id="home-birthday"
                  title={t("home.birthdayTitle")}
                  tone="action"
                  icon={Cake}
                />
                <NextBirthday neighbors={birthdayNeighbors} />
              </section>
            </div>

            <div className="grid content-start gap-4 sm:gap-5">
              {banners.length > 0 && (
                <section aria-labelledby="home-banners" className="panel">
                  <LeafHeading
                    id="home-banners"
                    title={t("home.bannersTitle")}
                    tone="neighbors"
                    icon={Sparkles}
                    action={
                      <ArrowLink href={`/guides/${BANNER_GUIDE_SLUG}`}>
                        {t("home.bannersMore")}
                      </ArrowLink>
                    }
                  />
                  <OngoingBanners banners={banners} />
                </section>
              )}
            </div>

            <div className="grid content-start gap-4 sm:gap-5">
              {codes.length > 0 && (
                <section aria-labelledby="home-codes" className="panel">
                  <LeafHeading
                    id="home-codes"
                    title={t("home.codesTitle")}
                    tone="action"
                    icon={Gift}
                    count={codes.length}
                  />
                  <p className="text-fine text-muted">{t("home.codesLead")}</p>
                  <ul className="mt-2.5 flex flex-wrap gap-1.5">
                    {codes.map((code) => (
                      <li key={code}>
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
                  <p className="mt-2.5 text-fine">
                    <Link
                      href={`/guides/${REDEEM_GUIDE_SLUG}`}
                      className="link"
                    >
                      {t("home.codesMore")}
                    </Link>
                  </p>
                </section>
              )}

              <section aria-labelledby="home-help" className="panel">
                <LeafHeading
                  id="home-help"
                  title={t("home.helpTitle")}
                  icon={HeartHandshake}
                />
                <p className="text-small leading-normal">
                  {t("home.helpBody")}{" "}
                  {unknownPages > 0
                    ? t("home.helpUnknown", { count: unknownPages })
                    : t("home.helpComplete")}
                </p>
              <p className="mt-2 text-small">
                <ArrowLink href="/contribute">{t("home.helpStart")}</ArrowLink>
              </p>
              </section>
            </div>
          </div>

          <section aria-labelledby="home-updates" className="panel">
            <LeafHeading
              id="home-updates"
              title={t("home.updatesTitle")}
              tone="starsea"
              icon={History}
              action={
                <ArrowLink href="/changelog">{t("home.allChanges")}</ArrowLink>
              }
            />
            {siteChanges.length > 0 ? (
              <SiteChangeList changes={siteChanges.slice(0, RECENT_CHANGES)} />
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
