import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import DailyReset from "@/app/components/home/DailyReset";
import NextBirthday from "@/app/components/home/NextBirthday";
import OngoingBanners from "@/app/components/home/OngoingBanners";
import { PeopleTabs } from "@/app/components/home/PeopleTabs";
import { ThingsToDo } from "@/app/components/home/ThingsToDo";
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
import { NAV_GROUPS, OFF_MENU_KEYS, type NavItemKey } from "@/app/components/shell/nav";
import { SectionArt } from "@/app/components/shell/SectionArt";
import { ArtMark } from "@/app/components/icons/ArtMark";
import { IconTile } from "@/app/components/ui";
import { SpecimenArt } from "@/app/components/art/SpecimenArt";
import { CalendarDays, Clock, Gift, Star, type LucideIcon } from "lucide-react";
import { BlueprintPicks } from "@/app/components/blueprints/BlueprintPicks";
import { Link } from "@/i18n/navigation";
import { SeasonDaysLeft } from "@/app/components/server/SeasonDaysLeft";
import { seasonEndNow, seasonName as endingSeason } from "@/lib/season-now";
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
import { entityHref, isDish } from "@/lib/entity-links";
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
const SEASON_TILES = 6;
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
    <Link href={href} className="link inline-flex min-h-11 items-center gap-1 sm:min-h-8">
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

async function SeasonPanel({
  title,
  season,
  entries,
  guideHref,
  ending,
}: {
  title: string;
  season: Season;
  entries: TodayEntry[];
  guideHref: string | null;
  ending: ReactNode;
}) {
  const t = await getTranslations("home");
  const picks = entries.slice(0, SEASON_TILES);
  return (
    <section
      aria-labelledby="home-season"
      className="on-sheet glow-lantern relative z-[2] rounded-[1.375rem] bg-surface-flat p-5 sm:p-6"
    >
      <h2 id="home-season" className="text-[1.5rem] leading-tight font-semibold sm:text-[1.75rem]">
        {title}
      </h2>
      <p className="mt-1.5 text-small text-muted">
        <strong className="font-bold text-ink">{t("onlyIn", { season })}</strong>
        <span className="ml-2 tabular-nums">{t("creatureCount", { count: entries.length })}</span>
      </p>
      {ending}
      <ul className="mt-4 flex flex-wrap items-center gap-y-2">
        {picks.map((entry) => (
          <li key={entry.art.id} className="-ml-2.5 first:ml-0">
            <Link
              href={entityHref(entry)}
              title={entry.name}
              className="grid size-[3.25rem] place-items-center overflow-hidden rounded-ctl border-[3px] border-surface-flat bg-peach no-underline hover:bg-peach-deep!"
            >
              <SpecimenArt source={entry.art} label={entry.name} className="size-11" />
            </Link>
          </li>
        ))}
        <li className="ml-3">
          <Link href="/tools/catch-now" className="inline-flex min-h-11 min-w-11 items-center justify-center font-bold text-muted no-underline hover:underline">
            +{entries.length - picks.length}
            <span className="sr-only"> {t("seeAll")}</span>
          </Link>
        </li>
      </ul>
      {guideHref && (
        <p className="mt-3">
          <Link href={guideHref} className="link inline-flex min-h-11 items-center gap-1.5">
            {t("seasonGuide")}
            <Icon name="arrow" className="size-4" />
          </Link>
        </p>
      )}
    </section>
  );
}

function TodayBlock({
  id,
  icon: Glyph,
  title,
  count,
  children,
}: {
  id: string;
  icon: LucideIcon;
  title: string;
  count?: number;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="grid min-w-0 grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3">
      <Glyph aria-hidden className="mt-0.5 size-6 text-lantern-text" strokeWidth={1.75} />
      <div className="flex min-w-0 flex-col gap-2">
        <h2 id={id} className="text-small font-bold text-muted">
          {title}
          {count !== undefined && <span className="ml-2 tabular-nums">{count}</span>}
        </h2>
        {children}
      </div>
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
  const codesHref = "/redeemable-codes";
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
    gallery: gallery.length + recipes.filter(isDish).length,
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
        .filter((key) => !isCore(key) && key !== "tools" && !OFF_MENU_KEYS.includes(key))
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

  const ending = seasonGuide ? await seasonEndNow(seasonGuide.slug) : null;
  const title = seasonName && !ending?.over
    ? t("home.heroSeason", { season: seasonName })
    : t("home.heroToday");
  const cozy = locale === DEFAULT_LOCALE;

  return (
    <>
      <section aria-labelledby="home-title" className="band-night overflow-hidden pt-6 pb-[clamp(6rem,14vw,10.5rem)] lg:pt-12">
        <div className="afterglow" />
        <svg
          viewBox="0 0 560 300"
          fill="none"
          aria-hidden
          className="constellation pointer-events-none absolute top-6 right-[max(2rem,calc((100vw-80.5rem)/2+2.75rem))] hidden w-[min(26rem,34%)] lg:block"
        >
          <g stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M30 210 120 150 210 176 292 96 392 118 470 44" />
            <path d="M292 96 330 200 410 238" />
            <path d="M120 150 96 70" />
          </g>
          <g>
            <circle className="node" cx="30" cy="210" r="3" />
            <circle className="node" cx="120" cy="150" r="4" />
            <circle className="node" cx="210" cy="176" r="3" />
            <circle className="node hot" cx="292" cy="96" r="5.5" />
            <circle className="node" cx="392" cy="118" r="3.5" />
            <circle className="node" cx="470" cy="44" r="4" />
            <circle className="node" cx="330" cy="200" r="3" />
            <circle className="node" cx="410" cy="238" r="3.5" />
            <circle className="node" cx="96" cy="70" r="3" />
          </g>
        </svg>
        <div className="container-page relative z-[2]">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.9fr)] lg:items-end lg:gap-16">
            <div className="min-w-0">
              <h1 id="home-title" className="max-w-[15ch] text-hero text-balance">
                {cozy ? (
                  <>
                    <span className="sr-only">{t("homeIntro.heroName")}: </span>
                    {t.rich("homeIntro.heroLine", {
                      gold: (chunks) => <em className="font-bold text-lantern not-italic">{chunks}</em>,
                    })}
                  </>
                ) : (
                  t("homeIntro.heroName")
                )}
              </h1>
              <p className="mt-4 max-w-[44ch] text-[1.1875rem] leading-[1.55] text-muted">
                {t.rich(cozy ? "homeIntro.heroLede" : "homeIntro.oneLine", {
                  link: (chunks) => (
                    <Link href="/about" className="link font-normal! text-night-soft [--c-underline:var(--night-line)] [text-decoration-thickness:1px]">
                      {chunks}
                    </Link>
                  ),
                })}
              </p>
              <SearchTrigger variant="hero" className="mt-5 sm:mt-6" />
            </div>
            {seasonal.length > 0 && (
              <SeasonPanel
                title={title}
                season={season}
                entries={seasonal}
                guideHref={seasonGuide ? `/guides/${seasonGuide.slug}` : null}
                ending={
                  seasonGuide && ending ? (
                    <SeasonDaysLeft
                      season={endingSeason(seasonGuide.name, locale as Locale)}
                      ending={ending}
                      className="mt-1 text-small text-muted"
                    />
                  ) : null
                }
              />
            )}
          </div>
        </div>
        <div className="hills" />
      </section>

      <div className="container-page flex flex-col gap-12 pb-12 lg:gap-16 lg:pb-16">
        <section aria-label={t("home.labelToday")} className="grid grid-cols-2 gap-x-6 gap-y-8 max-lg:hidden xl:grid-cols-4">
          <TodayBlock id="home-reset" icon={Clock} title={t("home.resetTitle")}>
            <DailyReset />
          </TodayBlock>
          <TodayBlock id="home-birthday" icon={CalendarDays} title={t("home.birthdayTitle")}>
            <NextBirthday neighbors={birthdayNeighbors} />
          </TodayBlock>
          {codes.length > 0 && (
            <TodayBlock id="home-codes" icon={Gift} title={t("home.codesTitle")} count={codes.length}>
              <p className="text-small text-muted">{t("home.codesLead")}</p>
              <ul className="flex flex-wrap gap-2">
                {codes.slice(0, DESK_CODES).map((code) => (
                  <li key={code}>
                    <a
                      href={redeemUrl(code, locale as Locale)}
                      target="_blank"
                      rel="noopener nofollow"
                      className="inline-flex min-h-11 items-center rounded-ctl bg-raise px-3 font-mono text-fine font-bold tracking-wide text-ink no-underline transition-colors duration-150 hover:bg-peach"
                    >
                      {code}
                    </a>
                  </li>
                ))}
              </ul>
              <p className="text-small font-bold">
                <ArrowLink href={codesHref}>{t("home.codesAll", { count: codes.length })}</ArrowLink>
              </p>
            </TodayBlock>
          )}
          {banners.length > 0 && (
            <TodayBlock id="home-banners" icon={Star} title={t("home.bannersTitle")}>
              <OngoingBanners banners={banners} href={bannersHref} limit={2} />
              <p className="text-small font-bold">
                <ArrowLink href={bannersHref}>{t("home.bannersMore")}</ArrowLink>
              </p>
            </TodayBlock>
          )}
        </section>

        <section aria-labelledby="home-today-list" className="-mt-2 lg:hidden">
          <h2 id="home-today-list" className="sr-only">
            {t("home.labelToday")}
          </h2>
          <ul className="flex flex-col divide-y divide-line">
            <ResetLine />
            <BirthdayLine neighbors={birthdayNeighbors} />
            {banners.length > 0 && <BannerLine banners={banners} href={bannersHref} />}
            {codes.length > 0 && <CodesLine codes={codes} href={codesHref} />}
            <MarketLine />
          </ul>
        </section>

        <div className="max-lg:hidden">
          <TodayCard {...todayCardData(entries)} />
        </div>

        <ThingsToDo />

        <section aria-labelledby="home-browse" className="grid gap-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.6fr)] lg:gap-16">
          <div className="lg:sticky lg:top-24 lg:self-start">
            <h2 id="home-browse" className="text-heading">
              {t("home.labelBrowse")}
            </h2>
            <p className="mt-2 max-w-[28ch] text-muted">
              {t("home.trustLine")}{" "}
              <Link href="/about#about-honest" className="link">
                {t("home.trustLink")}
              </Link>
            </p>
          </div>
          <ul>
            {CORE_SECTIONS.map((section) => (
              <li key={section} className="min-w-0 border-t border-line-strong last:border-b">
                <Link
                  href={`/${section}`}
                  className="group/core grid min-h-[5.25rem] grid-cols-[3.25rem_minmax(0,1fr)_auto] items-center gap-4 px-2 py-3 no-underline hover:bg-peach!"
                >
                  <span className="grid size-[3.25rem] place-items-center rounded-ctl bg-night">
                    <SectionArt section={section} className="size-9 rounded-ctl" />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-display text-[1.375rem] leading-tight font-semibold group-hover/core:underline sm:text-[1.75rem]">
                      {t(`nav.${section}`)}
                    </span>
                    <span className="block text-small text-muted">{t(`home.tileBlurb.${section}`)}</span>
                  </span>
                  <span className="text-right">
                    <span className="block font-display text-[1.75rem] leading-none font-medium tabular-nums sm:text-[2.25rem]">
                      {coreCounts[section]}
                    </span>
                    <span className="mt-1 block text-micro font-bold text-muted">
                      {t(`browse.directories.${section}.noun`)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="home-more">
          <h2 id="home-more" className="text-heading">
            {t("home.labelMore")}
          </h2>
          <div className="mt-6 grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 lg:grid-cols-6">
            {groups.map((group) => (
              <nav key={group.key} aria-labelledby={`home-group-${group.key}`} className="min-w-0">
                <h3
                  id={`home-group-${group.key}`}
                  className="mb-2 border-b border-line-strong pb-2 text-subhead font-semibold"
                >
                  {group.label}
                </h3>
                <ul className="flex flex-col">
                  {group.links.map((link) => (
                    <li key={link.key} className="min-w-0">
                      <Link
                        href={link.href}
                        className="group/more flex min-h-11 items-center gap-2.5 py-1 text-small font-bold text-ink no-underline"
                      >
                        <SectionArt section={link.art} className="size-8 rounded-ctl" />
                        <span className="min-w-0 leading-tight group-hover/more:underline">{link.label}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
            <nav aria-labelledby="home-group-tools" className="min-w-0">
              <h3 id="home-group-tools" className="mb-2 border-b border-line-strong pb-2 text-subhead font-semibold">
                {t("nav.tools")}
              </h3>
              <ul className="flex flex-col">
                {HERO_TOOLS.map((tool) => (
                  <li key={tool.key} className="min-w-0">
                    <Link
                      href={tool.href}
                      className="group/more flex min-h-11 items-center gap-2.5 py-1 text-small font-bold text-ink no-underline"
                    >
                      <ArtMark name={tool.art} className="size-8 rounded-ctl" />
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
          <BlueprintPicks limit={3} more />
        </Suspense>
      </div>

      <section aria-label={t("home.peopleTabs")} className="band-night py-14 lg:py-16">
        <div className="container-page">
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
        </div>
      </section>

      <section aria-labelledby="home-updates" className="container-page grid gap-6 py-12 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.6fr)] lg:gap-16 lg:py-16">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 lg:flex-col lg:justify-start">
          <h2 id="home-updates" className="text-heading">
            {t("home.updatesTitle")}
          </h2>
          <ArrowLink href="/changelog">
            <SeeAll full={t("home.allChanges")} short={t("home.seeAll")} />
          </ArrowLink>
        </div>
        <div className="min-w-0">
          {changes.length > 0 ? (
            <SiteChangeList changes={changes.slice(0, RECENT_CHANGES)} clamp />
          ) : updates.length > 0 ? (
            <ChangeList updates={updates} translatedOnly />
          ) : (
            <p className="text-muted">{t("home.updatesEmpty")}</p>
          )}
        </div>
      </section>
    </>
  );
}

export default withMessages(["home", "homeIntro", "marketBoard", "profit"], HomePage);
