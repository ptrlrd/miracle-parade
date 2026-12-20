import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import DailyReset from "@/app/components/home/DailyReset";
import { homeCard } from "@/app/components/home/home-styles";
import NextBirthday from "@/app/components/home/NextBirthday";
import OngoingBanners from "@/app/components/home/OngoingBanners";
import { PeopleTabs } from "@/app/components/home/PeopleTabs";
import TodayCard from "@/app/components/home/TodayCard";
import {
  BannerLine,
  BirthdayLine,
  CodesLine,
  MarketLine,
  ResetLine,
} from "@/app/components/home/TodayLines";
import { seasonForMonth, todayCardData, type TodayEntry, type TodayNeighbor } from "@/app/components/home/today";
import SearchTrigger from "@/app/components/search/SearchTrigger";
import { ChangeList, Icon } from "@/app/components/shell";
import SiteChangeList from "@/app/components/shell/SiteChangeList";
import { NAV_GROUPS, type NavItemKey } from "@/app/components/shell/nav";
import { SectionArt } from "@/app/components/shell/SectionArt";
import { ArtMark } from "@/app/components/icons/ArtMark";
import { IconTile, LeafHeading } from "@/app/components/ui";
import { BlueprintPicks } from "@/app/components/blueprints/BlueprintPicks";
import { Link } from "@/i18n/navigation";
import { SEASON_GUIDE } from "@/lib/site";
import { HERO_TOOLS, TOOL_LINKS } from "@/lib/tool-links";
import {
  getGuide,
  listCommunitySections,
  listEntities,
  listGallery,
  listSiteChanges,
  listUpdates,
  resolveRefs,
} from "@/lib/api";
import { entityHref } from "@/lib/entity-links";
import { cn } from "@/lib/cn";
import { communitySectionHref } from "@/lib/community";
import { hasTranslation, localize } from "@/lib/localize";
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
import { alternatesFor, shareMeta, twitterCard } from "@/lib/seo";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/locales";
import type { Entity, Season } from "@/types/game-data";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const [locale, t] = await Promise.all([
    getLocale() as Promise<Locale>,
    getTranslations("site"),
  ]);
  const openGraph = shareMeta(locale, {
    title: `${t("homeTitle")} | ${t("name")}`,
    description: t("description"),
    href: "/",
  });
  return {
    alternates: alternatesFor("/", locale),
    openGraph,
    twitter: twitterCard(openGraph.images),
  };
}

const RECENT_UPDATES = 4;
const RECENT_CHANGES = 5;
const PEOPLE_SHOWN = 12;
const DESK_CODES = 3;
const DESK_POOLS = 4;
const SEASON_TILES = 6;
const PHONE_SEASON_TILES = 4;
const CORE_SECTIONS = ["neighbors", "gallery", "furniture", "recipes", "starsea"] as const;
type CoreSection = (typeof CORE_SECTIONS)[number];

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

function onlyIn(entry: TodayEntry, season: Season): boolean {
  return (
    entry.rules.length > 0 &&
    entry.rules.every((rule) => rule.seasons?.length === 1 && rule.seasons[0] === season)
  );
}

async function SeasonStrip({
  season,
  entries,
  guideHref,
}: {
  season: Season;
  entries: TodayEntry[];
  guideHref: string | null;
}) {
  const t = await getTranslations("home");
  const picks = entries.slice(0, SEASON_TILES);
  return (
    <section aria-labelledby="home-season" className="mt-4 max-w-[35rem] sm:mt-6">
      <div className="flex flex-wrap items-baseline gap-x-2.5 px-0.5">
        <h2 id="home-season" className="font-display text-headline leading-tight font-extrabold">
          {t("onlyIn", { season })}
        </h2>
        <span className="text-small font-bold text-muted tabular-nums">
          {t("creatureCount", { count: entries.length })}
        </span>
        {guideHref && (
          <span className="ml-auto text-small font-bold">
            <ArrowLink href={guideHref}>{t("seasonGuide")}</ArrowLink>
          </span>
        )}
      </div>
      <ul className="mt-2.5 grid grid-cols-5 gap-2 sm:grid-cols-7">
        {picks.map((entry, at) => (
          <li key={entry.art.id} className={cn("min-w-0", at >= PHONE_SEASON_TILES && "max-sm:hidden")}>
            <Link
              href={entityHref(entry)}
              className="group/pick block rounded-ctl text-center text-micro leading-[1.15] font-extrabold text-ink"
            >
              <IconTile entity={entry.art} size="fill" className="mb-1" />
              <span className="tile-name line-clamp-2 break-words hyphens-auto group-hover/pick:underline">{entry.name}</span>
            </Link>
          </li>
        ))}
        <li className="min-w-0">
          <Link
            href="/tools/catch-now"
            className="group/pick block rounded-ctl text-center text-micro leading-[1.15] font-extrabold text-ink"
          >
            <span className="mb-1 flex aspect-square w-full items-center justify-center rounded-ctl border-[3px] border-action-press/40 bg-action font-display text-subhead font-extrabold text-action-ink tabular-nums">
              <span className="sm:hidden">+{entries.length - Math.min(picks.length, PHONE_SEASON_TILES)}</span>
              <span className="max-sm:hidden">+{entries.length - picks.length}</span>
            </span>
            <span className="group-hover/pick:underline">{t("seeAll")}</span>
          </Link>
        </li>
      </ul>
    </section>
  );
}

async function HomePage() {
  const [locale, t] = await Promise.all([getLocale(), getTranslations()]);
  const [
    everyone,
    gallery,
    furniture,
    recipes,
    planetoids,
    updates,
  ] = await Promise.all([
    listEntities("neighbor"),
    listGallery(),
    listEntities("furniture"),
    listEntities("recipe"),
    listEntities("planetoid"),
    listUpdates({ limit: RECENT_UPDATES }),
  ]);
  const [codeGuide, bannerGuide, siteChanges, seasonGuide, date] = await Promise.all([
    getGuide(REDEEM_GUIDE_SLUG),
    getGuide(BANNER_GUIDE_SLUG),
    listSiteChanges(),
    SEASON_GUIDE ? getGuide(SEASON_GUIDE) : null,
    today(),
  ]);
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
    Date.parse(`${date}T00:00:00Z`),
  )
    .sort((a, b) => (b.firstSeen ?? "").localeCompare(a.firstSeen ?? ""))
    .map((code) => code.code);
  const codes = listed.length > 0 ? listed : redeemCodes(codeGuide?.notes?.eng ?? "");
  const codesHref = `/guides/${REDEEM_GUIDE_SLUG}`;
  const bannersHref = `/guides/${BANNER_GUIDE_SLUG}`;

  const entries = await getTodayEntries(locale as Locale);
  const season = seasonForMonth(Number(date.slice(5, 7)));
  const seasonName = !seasonGuide
    ? ""
    : locale === DEFAULT_LOCALE || hasTranslation(seasonGuide.name, locale as Locale)
      ? localize(seasonGuide.name, locale as Locale).split(":")[0]
      : t(`season.${season}`);
  const changes =
    locale === DEFAULT_LOCALE
      ? siteChanges
      : siteChanges.filter((change) => hasTranslation(change.title, locale as Locale));
  const seasonal = entries
    .filter((entry) => onlyIn(entry, season))
    .sort((a, b) => (b.rarity ?? 0) - (a.rarity ?? 0) || a.catalogNo - b.catalogNo);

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

  const coreCounts: Record<CoreSection, number> = {
    neighbors: neighbors.length,
    gallery: gallery.length,
    furniture: furniture.length,
    recipes: recipes.length,
    starsea: planetoids.length,
  };
  const isCore = (key: NavItemKey) => (CORE_SECTIONS as readonly string[]).includes(key);
  const groups = [
    ...NAV_GROUPS.map((group) => ({
      key: group.key,
      label: t(`nav.groups.${group.key}`),
      links: group.items
        .filter((key) => !isCore(key) && key !== "tools")
        .map((key) => ({ key, href: `/${key}`, label: t(`nav.${key}`), art: key })),
    })),
    ...(communitySections.length > 0
      ? [
          {
            key: "community",
            label: t("nav.groups.community"),
            links: communitySections.map((section) => ({
              key: `community-${section.slug}`,
              href: communitySectionHref(section.slug),
              label: section.name,
              art: "community" as const,
            })),
          },
        ]
      : []),
  ].filter((group) => group.links.length > 0);

  const title = seasonName
    ? t("home.heroSeason", { season: seasonName })
    : t("home.heroToday");

  return (
    <div className="container-page">
      <section
        aria-labelledby="home-title"
        className="grid items-center gap-x-[1.875rem] gap-y-4 px-1 pt-5 pb-5 sm:pt-11 sm:pb-[1.875rem] lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]"
      >
        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          <h1 id="home-title" className="px-1 text-small font-extrabold text-muted">
            {t("homeIntro.heroName")}
          </h1>
          <h2 className="mt-1.5 max-w-[14em] text-hero text-balance text-shadow-hero">{title}</h2>
          {seasonal.length > 0 && (
            <SeasonStrip
              season={season}
              entries={seasonal}
              guideHref={seasonGuide ? `/guides/${seasonGuide.slug}` : null}
            />
          )}
          <SearchTrigger variant="hero" className="mt-5 sm:mt-6" />
        </div>
        <section aria-labelledby="home-today-list" className={cn(homeCard, "-mx-1 gap-0 lg:hidden")}>
          <LeafHeading
            id="home-today-list"
            title={t("home.labelToday")}
            tone="action"
            className="mb-1"
          />
          <ul className="flex flex-col divide-y-2 divide-dashed divide-line">
            <ResetLine />
            <BirthdayLine neighbors={birthdayNeighbors} />
            {banners.length > 0 && <BannerLine banners={banners} href={bannersHref} />}
            {codes.length > 0 && <CodesLine codes={codes} href={codesHref} />}
            <MarketLine />
          </ul>
        </section>
        <div className="flex min-w-0 flex-col gap-3 px-1 text-small text-muted lg:col-start-1 lg:row-start-2 lg:mt-4 lg:max-w-[34em]">
          <div className="flex flex-col gap-2">
            <p>
              {t("homeIntro.introGame", {
                neighbors: neighbors.length,
                furniture: furniture.length,
                recipes: recipes.length,
              })}
            </p>
            <p>
              {t.rich("homeIntro.introSite", {
                link: (chunks) => (
                  <Link href="/about" className="link">
                    {chunks}
                  </Link>
                ),
              })}
            </p>
          </div>
          <p className="max-sm:hidden">
            {t("home.trustLine")}{" "}
            <Link href="/about#about-honest" className="link">
              {t("home.trustLink")}
            </Link>
          </p>
        </div>
        <div className="min-w-0 max-lg:hidden lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <TodayCard {...todayCardData(entries)} />
        </div>
      </section>

      <div className="flex flex-col gap-6 pb-8 lg:gap-7">
        <section aria-label={t("home.labelToday")} className="grid grid-cols-3 gap-5 max-lg:hidden">
          <section aria-labelledby="home-reset" className={homeCard}>
            <LeafHeading id="home-reset" title={t("home.resetTitle")} tone="action" className="mb-0" />
            <DailyReset />
          </section>
          <section aria-labelledby="home-birthday" className={homeCard}>
            <LeafHeading id="home-birthday" title={t("home.birthdayTitle")} tone="action" className="mb-0" />
            <NextBirthday neighbors={birthdayNeighbors} />
          </section>
          {codes.length > 0 && (
            <section aria-labelledby="home-codes" className={homeCard}>
              <LeafHeading
                id="home-codes"
                title={t("home.codesTitle")}
                tone="action"
                count={codes.length}
                className="mb-0"
              />
              <p className="text-fine text-muted">{t("home.codesLead")}</p>
              <ul className="flex flex-wrap gap-1.5">
                {codes.slice(0, DESK_CODES).map((code) => (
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
              <p className="mt-auto self-end text-small font-bold">
                <ArrowLink href={codesHref}>{t("home.codesAll", { count: codes.length })}</ArrowLink>
              </p>
            </section>
          )}
          {banners.length > 0 && (
            <section aria-labelledby="home-banners" className={cn(homeCard, "col-span-3")}>
              <LeafHeading
                id="home-banners"
                title={t("home.bannersTitle")}
                tone="starsea-call"
                className="mb-0"
                action={<ArrowLink href={bannersHref}>{t("home.bannersMore")}</ArrowLink>}
              />
              <OngoingBanners banners={banners} href={bannersHref} limit={DESK_POOLS} row />
            </section>
          )}
        </section>

        <section aria-labelledby="home-browse" className="lg:mt-3">
          <h2 id="home-browse" className="sr-only">
            {t("home.labelBrowse")}
          </h2>
          <ul className="grid gap-x-4 gap-y-2 sm:grid-cols-3 sm:gap-y-6 lg:grid-cols-5">
            {CORE_SECTIONS.map((section) => (
              <li key={section} className="min-w-0">
                <Link
                  href={`/${section}`}
                  className="group/core flex items-center gap-3.5 rounded-panel py-1 text-ink sm:flex-col sm:gap-2 sm:text-center"
                >
                  <SectionArt
                    section={section}
                    className="size-[4.5rem] rounded-[1.375rem] shadow-[0_5px_0_var(--edge)] motion-safe:transition-transform motion-safe:duration-150 group-hover/core:-translate-y-1 sm:size-28 sm:rounded-[2rem] sm:shadow-[0_7px_0_var(--edge)]"
                  />
                  <span className="min-w-0">
                    <span className="block font-display text-headline leading-tight font-extrabold group-hover/core:underline">
                      {t(`nav.${section}`)}
                    </span>
                    <span className="block text-small text-muted">
                      {t.rich("browse.countAll", {
                        total: coreCounts[section],
                        noun: t(`browse.directories.${section}.noun`),
                        n: (chunks) => <b className="font-extrabold text-ink tabular-nums">{chunks}</b>,
                      })}
                      <span aria-hidden> · </span>
                      {t(`home.tileBlurb.${section}`)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="home-more" className={cn(homeCard, "gap-4")}>
          <LeafHeading id="home-more" title={t("home.labelMore")} tone="action" className="mb-0" />
          <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3 lg:grid-cols-6">
            {groups.map((group) => (
              <nav key={group.key} aria-labelledby={`home-group-${group.key}`} className="min-w-0">
                <h3 id={`home-group-${group.key}`} className="mb-1 text-fine font-extrabold text-muted">
                  {group.label}
                </h3>
                <ul className="flex flex-col">
                  {group.links.map((link) => (
                    <li key={link.key} className="min-w-0">
                      <Link
                        href={link.href}
                        className="group/more flex min-h-11 items-center gap-2.5 rounded-ctl py-1 text-small font-extrabold text-ink"
                      >
                        <SectionArt section={link.art} className="size-8 rounded-[0.625rem]" />
                        <span className="min-w-0 leading-tight group-hover/more:underline">{link.label}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
            <nav aria-labelledby="home-group-tools" className="min-w-0">
              <h3 id="home-group-tools" className="mb-1 text-fine font-extrabold text-muted">
                {t("nav.tools")}
              </h3>
              <ul className="flex flex-col">
                {HERO_TOOLS.map((tool) => (
                  <li key={tool.key} className="min-w-0">
                    <Link
                      href={tool.href}
                      className="group/more flex min-h-11 items-center gap-2.5 rounded-ctl py-1 text-small font-extrabold text-ink"
                    >
                      <ArtMark name={tool.art} className="size-8 rounded-[0.625rem]" />
                      <span className="min-w-0 leading-tight group-hover/more:underline">
                        {t(`toolsPage.items.${tool.key}.title`)}
                      </span>
                    </Link>
                  </li>
                ))}
                <li className="min-w-0 pt-1 text-small font-bold">
                  <ArrowLink href="/tools">{t("home.toolsAll", { count: TOOL_LINKS.length })}</ArrowLink>
                </li>
              </ul>
            </nav>
          </div>
        </section>

        <Suspense fallback={null}>
          <div className={homeCard}>
            <BlueprintPicks limit={3} more />
          </div>
        </Suspense>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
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
              tone="action"
              className="mb-0"
              action={
                <ArrowLink href="/changelog">
                  <SeeAll full={t("home.allChanges")} short={t("home.seeAll")} />
                </ArrowLink>
              }
            />
            {changes.length > 0 ? (
              <SiteChangeList changes={changes.slice(0, RECENT_CHANGES)} clamp />
            ) : updates.length > 0 ? (
              <ChangeList updates={updates} translatedOnly />
            ) : (
              <p className="text-muted">{t("home.updatesEmpty")}</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

export default withMessages(["home", "homeIntro", "marketBoard", "profit"], HomePage);
