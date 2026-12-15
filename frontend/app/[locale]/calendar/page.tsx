import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { getSiteFormatter } from "@/i18n/server-format";
import { IconTile, LeafHeading } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/locales";
import { getCalendar, listEntities } from "@/lib/api";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { artSource } from "@/lib/placeholder-art";
import { SEASONS, type Critter, type Neighbor, type Season } from "@/types/game-data";
import { pageMetadata } from "@/lib/seo";
import { PageData } from "@/app/components/server/PageData";
import { TitleMark } from "@/app/components/icons/ArtMark";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return pageMetadata("/calendar", { title: t("nav.calendar"), description: t("calendar.lead") });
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

export default async function CalendarPage() {
  const t = await getTranslations();
  const format = await getSiteFormatter();
  const locale = (await getLocale()) as Locale;
  const [neighbors, critters, calendar] = await Promise.all([
    listEntities("neighbor", { locale }),
    listEntities("critter", { locale }),
    getCalendar(),
  ]);

  const born = (neighbors as Neighbor[])
    .filter((n) => n.birthday.value)
    .sort((a, b) => a.birthday.value!.day - b.birthday.value!.day);
  const seasonal = (critters as Critter[])
    .map((critter) => ({ critter, seasons: limitedSeasons(critter) }))
    .filter((row): row is { critter: Critter; seasons: Season[] } => row.seasons !== null);

  const monthName = (month: number) =>
    format.dateTime(new Date(Date.UTC(2024, month - 1, 1)), { month: "long", timeZone: "UTC" });
  const day = (iso: string) =>
    format.dateTime(new Date(`${iso}Z`), { dateStyle: "medium", timeZone: "UTC" });

  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/calendar"
        titleKey="nav.calendar"
        descriptionKey="calendar.lead"
        kind="WebPage"
      />
      <div className="sheet p-4 sm:p-[1.625rem]">
        <header className="max-w-measure">
          <div className="flex items-center gap-2.5">
            <TitleMark name="calendar" />
            <h1>{t("nav.calendar")}</h1>
          </div>
          <p className="mt-3 text-lead">{t("calendar.lead")}</p>
        </header>

        <section aria-labelledby="birthdays-heading" className="mt-8">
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
                <li key={month} className="panel flex flex-col gap-2">
                  <h3>{monthName(month)}</h3>
                  {people.length === 0 ? (
                    <p className="text-small text-muted">{t("calendar.noBirthdays")}</p>
                  ) : (
                    <ul className="flex flex-col gap-1.5">
                      {people.map((n) => (
                        <li key={n.id} className="flex items-center gap-2.5">
                          <IconTile entity={artSource(n)} size="sm" />
                          <Link href={entityHref(n)} className="link min-w-0 font-bold break-words">
                            {localize(n.name, locale)}
                          </Link>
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

        <section aria-labelledby="seasons-heading" className="mt-8">
          <LeafHeading
            id="seasons-heading"
            title={t("calendar.seasons")}
            tone="starsea"
            variant="article"
          />
          {calendar && calendar.seasons.length > 0 ? (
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
                    {calendar.seasons.map((row) => (
                      <tr key={row.start}>
                        <th scope="row">{t(`season.${row.season}`)}</th>
                        <td>{day(row.start)}</td>
                        <td>{day(row.end)}</td>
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

        <section aria-labelledby="seasonal-heading" className="mt-8">
          <LeafHeading
            id="seasonal-heading"
            title={t("calendar.seasonal")}
            tone="gallery"
            variant="article"
            count={seasonal.length}
          />
          <p className="mb-3 max-w-measure">{t("calendar.seasonalLead")}</p>
          <div className="grid gap-3 md:grid-cols-2">
            {SEASONS.map((season) => {
              const rows = seasonal.filter((row) => row.seasons.includes(season));
              return (
                <div key={season} className="panel">
                  <h3 className="mb-2">
                    {t(`season.${season}`)}{" "}
                    <span className="text-small font-bold text-muted">{rows.length}</span>
                  </h3>
                  <ul className="flex flex-wrap gap-x-3 gap-y-1.5">
                    {rows.map(({ critter }) => (
                      <li key={critter.id} className="flex items-center gap-1.5">
                        <IconTile entity={artSource(critter)} size="sm" />
                        <Link href={entityHref(critter)} className="link text-small font-bold">
                          {localize(critter.name, locale)}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>

        {calendar && calendar.market.length > 0 && (
          <section aria-labelledby="market-heading" className="mt-8">
            <LeafHeading
              id="market-heading"
              title={t("calendar.market")}
              tone="recipes"
              variant="article"
              count={calendar.market.length}
            />
            <p className="mb-3 max-w-measure">{t("calendar.marketLead")}</p>
            <div className="overflow-x-auto rounded-ctl">
              <table className="wiki-table">
                <thead>
                  <tr>
                    <th scope="col">{t("calendar.when")}</th>
                    <th scope="col">{t("calendar.crops")}</th>
                  </tr>
                </thead>
                <tbody>
                  {calendar.market.map((row) => (
                    <tr key={row.start}>
                      <th scope="row" className="whitespace-nowrap">
                        {day(row.start)} – {day(row.end)}
                      </th>
                      <td>
                        {[
                          ...new Set(
                            row.groups.flatMap((g) => g.crops.map((c) => localize(c, locale))),
                          ),
                        ].join(", ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
