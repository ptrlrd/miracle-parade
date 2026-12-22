import type { Metadata } from "next";
import { ChevronDown } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { getSiteFormatter } from "@/i18n/server-format";
import { IconTile, JumpRow, LeafHeading } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { getCalendar, getGuide, listEntities, type CalendarData } from "@/lib/api";
import { BANNER_GUIDE_SLUG, parseBanners } from "@/lib/banners";
import { getDataTable } from "@/lib/data-tables";
import type { ClockWindow } from "@/lib/event-clock";
import { EVENTS_TABLE, readGameEvents } from "@/lib/game-events";
import { CalendarTimeline } from "@/app/components/calendar/CalendarTimeline";
import { CalendarEvents } from "@/app/components/calendar/CalendarEvents";
import { ComingUp } from "@/app/components/calendar/ComingUp";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { artSource } from "@/lib/placeholder-art";
import { SEASONS, type Critter, type Neighbor, type Season } from "@/types/game-data";
import { pageMetadata } from "@/lib/seo";
import { today } from "@/lib/today";
import { PageData } from "@/app/components/server/PageData";
import { SeasonalCreatures, type SeasonalCreature } from "@/app/components/calendar/SeasonalCreatures";
import { seasonForMonth } from "@/app/components/home/today";
import { cn } from "@/lib/cn";
import { SharePage } from "@/app/components/share/SharePage";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return pageMetadata("/calendar", { title: t("calendar.pageTitle"), description: t("calendar.lead") });
}

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);

function limitedSeasons(critter: Critter): Season[] | null {
  const found = new Set<Season>();
  for (const rule of critter.spawn) {
    if (!rule.seasons || rule.seasons.length === 0) return null;
    for (const season of rule.seasons) found.add(season);
  }
  return found.size > 0 && found.size < SEASONS.length ? [...found] : null;
}

async function CalendarPage() {
  const t = await getTranslations();
  const format = await getSiteFormatter();
  const locale = (await getLocale()) as Locale;
  const [neighbors, critters, calendar, date, bannerGuide, eventsTable] = await Promise.all([
    listEntities("neighbor", { locale }),
    listEntities("critter", { locale }),
    getCalendar(),
    today(),
    getGuide(BANNER_GUIDE_SLUG),
    getDataTable(EVENTS_TABLE),
  ]);
  const banners = parseBanners(bannerGuide?.notes?.eng ?? "");
  const cropNames = (row: CalendarData["market"][number]) =>
    [...new Set(row.groups.flatMap((group) => group.crops.map((crop) => localize(crop, locale))))].join(", ");
  const windows: ClockWindow[] = [
    ...(calendar?.seasons ?? []).map((row) => ({
      key: row.start,
      kind: "season" as const,
      title: t(`season.${row.season}`),
      start: row.start,
      end: row.end,
    })),
    ...(calendar?.market ?? []).map((row) => ({
      key: row.start,
      kind: "market" as const,
      title: t("events.marketTitle"),
      detail: cropNames(row),
      start: row.start,
      end: row.end,
    })),
  ];
  const now = Date.parse(`${date}T12:00:00Z`);
  const at = (iso: string) => Date.parse(`${iso}Z`);
  const isNow = (row: { start: string; end: string }) => at(row.start) <= now && now <= at(row.end);
  const market = calendar?.market ?? [];
  const pastWindows = market.filter((row) => at(row.end) < now);
  const comingWindows = market.filter((row) => at(row.end) >= now);
  const nowTag = (
    <span className="ml-2 inline-flex items-center rounded-ctl bg-note px-2 text-fine leading-5 font-extrabold text-ink">
      {t("calendar.now")}
    </span>
  );

  const gameEvents = readGameEvents(eventsTable, locale);
  const born = (neighbors as Neighbor[])
    .filter((n) => n.birthday.value)
    .sort((a, b) => a.birthday.value!.day - b.birthday.value!.day);
  const [, thisMonth, thisDay] = date.split("-").map(Number);
  const thisYear = Number(date.slice(0, 4));
  const dayKey = (month: number, dayOf: number) => month * 100 + dayOf;
  const byDate = [...born].sort(
    (a, b) =>
      dayKey(a.birthday.value!.month, a.birthday.value!.day) -
      dayKey(b.birthday.value!.month, b.birthday.value!.day),
  );
  const nextBorn =
    byDate.find(
      (n) => dayKey(n.birthday.value!.month, n.birthday.value!.day) >= dayKey(thisMonth, thisDay),
    ) ?? byDate[0];
  const nextKey = nextBorn ? dayKey(nextBorn.birthday.value!.month, nextBorn.birthday.value!.day) : -1;
  const isToday = nextKey === dayKey(thisMonth, thisDay);
  const seasonal = (critters as Critter[])
    .map((critter) => ({ critter, seasons: limitedSeasons(critter) }))
    .filter((row): row is { critter: Critter; seasons: Season[] } => row.seasons !== null);

  const monthName = (month: number) =>
    format.dateTime(new Date(Date.UTC(2024, month - 1, 1)), { month: "long", timeZone: "UTC" });
  const datesInOrder = () => {
    let shownYear = thisYear;
    return (iso: string) => {
      const when = new Date(`${iso}Z`);
      const year = when.getUTCFullYear();
      const changed = year !== shownYear;
      shownYear = year;
      return format.dateTime(when, {
        month: "short",
        day: "numeric",
        ...(changed ? { year: "numeric" } : {}),
        timeZone: "UTC",
      });
    };
  };
  const seasonRows = (calendar?.seasons ?? []).filter((row) => at(row.end) >= now);
  const seasonDay = datesInOrder();
  const currentSeason: Season =
    (calendar?.seasons ?? []).find((row) => isNow(row))?.season ?? seasonForMonth(thisMonth);
  const bySeason = Object.fromEntries(
    SEASONS.map((season) => [
      season,
      seasonal
        .filter((row) => row.seasons.includes(season))
        .map(
          ({ critter }): SeasonalCreature => ({
            id: critter.id,
            name: localize(critter.name, locale),
            href: entityHref(critter),
            art: artSource(critter),
          }),
        ),
    ]),
  ) as Record<Season, SeasonalCreature[]>;

  const marketTable = (rows: typeof market, day = datesInOrder()) => (
    <div className="overflow-x-auto rounded-ctl">
      <table className="wiki-table">
        <thead>
          <tr>
            <th scope="col">{t("calendar.when")}</th>
            <th scope="col">{t("calendar.crops")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.start} className={isNow(row) ? "[&>*]:bg-note/60" : undefined}>
              <th scope="row" className="sm:whitespace-nowrap">
                {day(row.start)} – {day(row.end)}
                {isNow(row) && nowTag}
              </th>
              <td>{cropNames(row)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <>
      <PageData
        href="/calendar"
        titleKey="nav.calendar"
        descriptionKey="calendar.lead"
        kind="WebPage"
      />
      <PageBand title={t("nav.calendar")} lead={t("calendar.lead")} actions={<SharePage title={t("nav.calendar")} />} />
      <PageBody>
        <JumpRow
              label={t("calendar.jump")}
              chips={[
                { id: "timeline", label: t("events.timelineTitle") },
                ...(gameEvents.length > 0 ? [{ id: "events", label: t("events.eventsTitle") }] : []),
                { id: "birthdays", label: t("calendar.birthdays") },
                { id: "coming-up", label: t("events.listTitle") },
                { id: "seasons", label: t("calendar.seasons") },
                { id: "seasonal", label: t("calendar.seasonal") },
                ...(market.length > 0 ? [{ id: "market", label: t("calendar.market") }] : []),
              ]}
            />

        <section id="timeline" aria-labelledby="timeline-title" className="mt-8 scroll-mt-32">
          <CalendarTimeline
            events={gameEvents}
            banners={banners}
            windows={windows}
            birthdays={born.map((n) => ({
              slug: n.slug,
              name: localize(n.name, locale),
              month: n.birthday.value!.month,
              day: n.birthday.value!.day,
            }))}
            lang={HTML_LANG[locale]}
          />
        </section>

        {gameEvents.length > 0 && (
          <section id="events" aria-labelledby="events-list" className="mt-8 scroll-mt-32">
            <CalendarEvents events={gameEvents} lang={HTML_LANG[locale]} serverNow={now} />
          </section>
        )}

        <section id="birthdays" aria-labelledby="birthdays-heading" className="mt-8 scroll-mt-32">
          <LeafHeading
            id="birthdays-heading"
            title={t("calendar.birthdays")}
            tone="neighbors"
            variant="article"
            count={born.length}
          />
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {MONTHS.map((month) => {
              const people = born.filter((n) => n.birthday.value!.month === month);
              return (
                <li
                  key={month}
                  className={cn("panel flex flex-col gap-2", people.length === 0 && "max-sm:hidden")}
                >
                  <h3>{monthName(month)}</h3>
                  {people.length === 0 ? (
                    <p className="text-small text-muted">{t("calendar.noBirthdays")}</p>
                  ) : (
                    <ul className="flex flex-col gap-1.5">
                      {people.map((n) => (
                        <li key={n.id} className="flex items-center gap-2.5">
                          <IconTile entity={artSource(n)} size="sm" />
                          <span className="min-w-0">
                            <Link href={entityHref(n)} className="link tap font-bold break-words">
                              {localize(n.name, locale)}
                            </Link>
                            {dayKey(month, n.birthday.value!.day) === nextKey && (
                              <span className="ml-1.5 inline-flex items-center rounded-ctl bg-note px-2 text-fine leading-5 font-extrabold whitespace-nowrap text-ink">
                                {isToday ? t("calendar.birthdayToday") : t("calendar.nextBirthday")}
                              </span>
                            )}
                          </span>
                          <span className="ml-auto text-small font-bold whitespace-nowrap text-muted">
                            {format.dateTime(
                              new Date(Date.UTC(2024, month - 1, n.birthday.value!.day)),
                              { month: "short", day: "numeric", timeZone: "UTC" },
                            )}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        <section id="coming-up" aria-labelledby="clock-list" className="mt-8 scroll-mt-32">
          <ComingUp banners={banners} windows={windows} />
        </section>

        <section id="seasons" aria-labelledby="seasons-heading" className="mt-8 scroll-mt-32">
          <LeafHeading
            id="seasons-heading"
            title={t("calendar.seasons")}
            tone="action"
            variant="article"
          />
          {seasonRows.length > 0 ? (
            <>
              <p className="mb-3 max-w-measure">{t("calendar.seasonsLead")}</p>
              <div className="overflow-x-auto rounded-ctl">
                <table className="wiki-table">
                  <thead>
                    <tr>
                      <th scope="col">{t("calendar.season")}</th>
                      <th scope="col">{t("calendar.from")}</th>
                      <th scope="col">{t("calendar.to")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {seasonRows.map((row) => (
                      <tr key={row.start} className={isNow(row) ? "[&>*]:bg-note/60" : undefined}>
                        <th scope="row" className="whitespace-nowrap">
                          {t(`season.${row.season}`)}
                          {isNow(row) && nowTag}
                        </th>
                        <td>{seasonDay(row.start)}</td>
                        <td>{seasonDay(row.end)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <p className="text-muted">{t("calendar.noDates")}</p>
          )}
        </section>

        <section id="seasonal" aria-labelledby="seasonal-heading" className="mt-8 scroll-mt-32">
          <LeafHeading
            id="seasonal-heading"
            title={t("calendar.seasonal")}
            tone="gallery"
            variant="article"
            count={seasonal.length}
          />
          <p className="mb-3 max-w-measure">{t("calendar.seasonalLead")}</p>
          <SeasonalCreatures bySeason={bySeason} current={currentSeason} />
        </section>

        {market.length > 0 && (
          <section id="market" aria-labelledby="market-heading" className="mt-8 scroll-mt-32">
            <LeafHeading
              id="market-heading"
              title={t("calendar.market")}
              tone="action"
              variant="article"
              count={comingWindows.length}
            />
            <p className="mb-3 max-w-measure">{t("calendar.marketLead")}</p>
            {marketTable(comingWindows)}
            {pastWindows.length > 0 && (
              <details className="group mt-4">
                <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-ctl border-2 border-line bg-chip px-4 font-display text-small font-extrabold text-ink hover:border-line-strong [&::-webkit-details-marker]:hidden">
                  <ChevronDown
                    aria-hidden
                    className="size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none"
                    strokeWidth={2.6}
                  />
                  {t("calendar.pastWindows", { count: pastWindows.length })}
                </summary>
                <div className="mt-3">
                  {marketTable([...pastWindows].reverse())}
                </div>
              </details>
            )}
          </section>
        )}
      </PageBody>
    </>
  );
}

export default withMessages(["calendar", "events"], CalendarPage);
