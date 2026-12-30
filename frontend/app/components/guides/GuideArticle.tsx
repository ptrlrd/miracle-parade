import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { RedeemCodeTable } from "@/app/components/guides/RedeemCodeTable";
import { SeasonPace } from "@/app/components/guides/SeasonPace";
import { guideAppendix } from "@/app/components/guides/GuideTables";
import { WrittenArticle, writtenMetadata } from "@/app/components/guides/WrittenArticle";
import { getGuide, type Guide } from "@/lib/api";
import { getDataTable } from "@/lib/data-tables";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { SeasonDaysLeft } from "@/app/components/server/SeasonDaysLeft";
import { PageMessages } from "@/app/components/shell/PageMessages";
import { DAILY_TABLE } from "@/lib/daily-footprints";
import { dailyAmount, readSeasonTracks, SEASON_PACE_ANCHOR, SEASON_PACE_TABLE } from "@/lib/season-pace";
import { seasonEndNow, seasonName } from "@/lib/season-now";
import { placeSeason } from "@/lib/place-guides";
import { SEASON_GUIDE } from "@/lib/site";
import { VIGNETTES_TABLE } from "@/lib/vignettes";
import { entityPath } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import {
  codeListChangedAt,
  monthLabel,
  newerDate,
  readRedeemTable,
  REDEEM_GUIDE_SLUG,
  REDEEM_TABLE,
  withoutCodeList,
} from "@/lib/redeem-codes";
import { guideTone } from "@/app/components/guides/guide-tone";
import { gameName } from "@/lib/seo";
import { today } from "@/lib/today";

async function datedGuide(slug: string): Promise<Guide | null> {
  const guide = await getGuide(slug);
  if (guide?.slug !== REDEEM_GUIDE_SLUG) return guide;
  const [table, day] = await Promise.all([getDataTable(REDEEM_TABLE), today()]);
  const changed = codeListChangedAt(table, day);
  const written = guide.contentUpdatedAt ?? guide.updatedAt;
  return { ...guide, updatedAt: changed ? newerDate(written, changed) : written };
}

export async function guideMetadata(slug: string): Promise<Metadata> {
  const guide = await datedGuide(slug);
  if (!guide) return {};
  const t = await getTranslations();
  const heading = guide.slug === REDEEM_GUIDE_SLUG ? await datedHeading(guide.name) : undefined;
  return writtenMetadata(guide, entityPath(guide), t("guides.titleSuffix"), heading);
}

async function datedHeading(name: Parameters<typeof localize>[0]): Promise<string> {
  const [locale, t] = await Promise.all([getLocale() as Promise<Locale>, getTranslations("guides")]);
  return t("datedTitle", {
    game: gameName(locale),
    name: localize(name, locale),
    month: monthLabel(await today(), locale),
  });
}

async function seasonPaceFacts(locale: Locale) {
  const [season, tasks] = await Promise.all([
    getDataTable(SEASON_PACE_TABLE).catch(() => null),
    getDataTable(DAILY_TABLE).catch(() => null),
  ]);
  const tracks = readSeasonTracks(season, locale);
  const daily = dailyAmount(tasks);
  return tracks && daily !== null ? { ...tracks, daily } : null;
}

export async function GuideArticle({ slug }: { slug: string }) {
  const guide = await datedGuide(slug);
  if (!guide) notFound();
  const t = await getTranslations();
  const category = guide.category.value;
  const dated = guide.slug === REDEEM_GUIDE_SLUG;
  const codes = dated ? readRedeemTable(await getDataTable(REDEEM_TABLE)) : [];
  const locale = (await getLocale()) as Locale;
  const place = placeSeason(guide.slug);
  const isSeasonGuide = guide.slug === SEASON_GUIDE;
  const season = isSeasonGuide ? guide.slug : place?.season;
  const ending = season ? await seasonEndNow(season) : null;
  const pace = isSeasonGuide && ending && !ending.over ? await seasonPaceFacts(locale) : null;
  const tone = guideTone(category);
  const appendix = await guideAppendix(guide.slug, locale, tone, localize(guide.notes, locale));
  return (
    <WrittenArticle
      tone={tone}
      trimBody={codes.length > 0 ? withoutCodeList : undefined}
      foldQuestions={!place}
      page={guide}
      appendix={appendix}
      href={entityPath(guide)}
      trail={guide.slug === REDEEM_GUIDE_SLUG ? [] : [{ name: t("nav.guides"), path: "/guides" }]}
      tag={category && t(`guides.category.${category}`)}
      words={{ noBody: t("guides.noBody"), footer: t("guides.footer"), edit: t("guides.edit") }}
      heading={dated ? await datedHeading(guide.name) : undefined}
      afterOpening={
        pace && ending ? (
          <PageMessages names={["seasonPace"]}>
            <SeasonPace
              tracks={pace.tracks}
              passLabel={pace.passLabel}
              daily={pace.daily}
              ending={ending}
              className="mt-6"
            />
          </PageMessages>
        ) : undefined
      }
      lead={
        codes.length > 0 ? (
          <RedeemCodeTable codes={codes} today={await today()} locale={locale} tone={tone} />
        ) : ending ? (
          <>
            <SeasonDaysLeft
              season={place ? t(place.name) : seasonName(guide.name, locale)}
              ending={ending}
              overNote={place ? t("place.seasonOver") : undefined}
              className="font-bold"
            />
            {pace && (
              <p className="mt-1">
                <a href={`#${SEASON_PACE_ANCHOR}`} className="link inline-flex min-h-11 items-center font-extrabold">
                  {t("seasonPace.title")}
                </a>
              </p>
            )}
          </>
        ) : guide.slug === VIGNETTES_TABLE ? (
          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-small sm:text-base">
            <Link href="/vignettes" className="link font-extrabold">
              {t("vignettes.pageLink")}
            </Link>
          </p>
        ) : undefined
      }
    />
  );
}
