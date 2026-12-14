import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Hourglass } from "lucide-react";
import type { TodayNeighbor } from "@/app/components/home/today";
import { EventClock } from "@/app/components/tools/EventClock";
import { EventTimeline } from "@/app/components/tools/EventTimeline";
import { SectionMark } from "@/app/components/ui";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { getCalendar, getGuide, listEntities } from "@/lib/api";
import { BANNER_GUIDE_SLUG, parseBanners } from "@/lib/banners";
import { getDataTable } from "@/lib/data-tables";
import type { ClockWindow } from "@/lib/event-clock";
import { EVENTS_TABLE, readGameEvents } from "@/lib/game-events";
import { localize } from "@/lib/localize";
import { artSource } from "@/lib/placeholder-art";
import { pageMetadata } from "@/lib/seo";
import { PageData } from "@/app/components/server/PageData";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("events");
  return pageMetadata("/tools/events", { title: t("pageTitle"), description: t("lead") });
}

export default async function EventClockPage() {
  const [locale, t, bannerGuide, calendar, neighbors, eventsTable] = await Promise.all([
    getLocale() as Promise<Locale>,
    getTranslations(),
    getGuide(BANNER_GUIDE_SLUG),
    getCalendar(),
    listEntities("neighbor"),
    getDataTable(EVENTS_TABLE),
  ]);
  const banners = parseBanners(bannerGuide?.notes?.eng ?? "");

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
      detail: [
        ...new Set(row.groups.flatMap((group) => group.crops.map((crop) => localize(crop, locale)))),
      ].join(", "),
      start: row.start,
      end: row.end,
    })),
  ];

  const birthdayNeighbors: TodayNeighbor[] = neighbors.flatMap((neighbor) =>
    neighbor.birthday.value
      ? [
          {
            art: artSource(neighbor),
            slug: neighbor.slug,
            name: localize(neighbor.name, locale),
            birthday: neighbor.birthday.value,
            loves: [],
          },
        ]
      : [],
  );

  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/tools/events"
        titleKey="events.pageTitle"
        descriptionKey="events.lead"
        kind="WebApplication"
        parent={{ href: "/tools", nameKey: "toolsPage.title" }}
      />
      <div className="sheet section-starsea flex flex-col gap-6 p-3.5 sm:p-[1.625rem]">
        <header>
          <p className="text-fine">
            <Link href="/tools" className="link">
              {t("nav.tools")}
            </Link>
          </p>
          <div className="mt-1 flex items-center gap-2.5">
            <SectionMark tone="action" icon={Hourglass} className="size-8 sm:size-9" />
            <h1>{t("events.title")}</h1>
          </div>
          <p className="mt-2 max-w-[68ch] text-small sm:text-base">{t("events.lead")}</p>
        </header>
        <EventTimeline
          events={readGameEvents(eventsTable, locale)}
          banners={banners}
          windows={windows}
          lang={HTML_LANG[locale]}
        />
        <EventClock
          banners={banners}
          windows={windows}
          neighbors={birthdayNeighbors}
        />
      </div>
    </div>
  );
}
