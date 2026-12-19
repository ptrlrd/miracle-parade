import { withMessages } from "@/app/components/shell/withMessages";
import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { RedeemCodeTable } from "@/app/components/guides/RedeemCodeTable";
import { WrittenArticle, writtenMetadata } from "@/app/components/guides/WrittenArticle";
import { getGuide } from "@/lib/api";
import { getDataTable } from "@/lib/data-tables";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { VIGNETTES_TABLE } from "@/lib/vignettes";
import { localize } from "@/lib/localize";
import { monthLabel, readRedeemTable, REDEEM_GUIDE_SLUG, REDEEM_TABLE, withoutCodeList } from "@/lib/redeem-codes";
import { guideTone } from "@/app/components/guides/guide-tone";
import { buildTimeSlugs } from "@/lib/site";
import { gameName } from "@/lib/seo";
import { today } from "@/lib/today";

type Props = { params: Promise<{ locale: string; slug: string }> };

export function generateStaticParams() {
  return buildTimeSlugs("slug");
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const guide = await getGuide(slug);
  if (!guide) return {};
  const t = await getTranslations();
  const heading = guide.slug === REDEEM_GUIDE_SLUG ? await datedHeading(guide.name) : undefined;
  return writtenMetadata(guide, `/guides/${guide.slug}`, t("guides.titleSuffix"), heading);
}

async function datedHeading(name: Parameters<typeof localize>[0]): Promise<string> {
  const [locale, t] = await Promise.all([getLocale() as Promise<Locale>, getTranslations("guides")]);
  return t("datedTitle", {
    game: gameName(locale),
    name: localize(name, locale),
    month: monthLabel(await today(), locale),
  });
}

async function Article({ params }: Props) {
  const { slug } = await params;
  const guide = await getGuide(slug);
  if (!guide) notFound();
  const t = await getTranslations();
  const category = guide.category.value;
  const dated = guide.slug === REDEEM_GUIDE_SLUG;
  const codes = dated ? readRedeemTable(await getDataTable(REDEEM_TABLE)) : [];
  const locale = (await getLocale()) as Locale;
  const tone = guideTone(category);
  return (
    <WrittenArticle
      tone={tone}
      trimBody={codes.length > 0 ? withoutCodeList : undefined}
      page={guide}
      href={`/guides/${guide.slug}`}
      trail={[{ name: t("nav.guides"), path: "/guides" }]}
      tag={category && t(`guides.category.${category}`)}
      words={{ noBody: t("guides.noBody"), footer: t("guides.footer"), edit: t("guides.edit") }}
      heading={dated ? await datedHeading(guide.name) : undefined}
      lead={
        codes.length > 0 ? (
          <RedeemCodeTable codes={codes} today={await today()} locale={locale} tone={tone} />
        ) : guide.slug === VIGNETTES_TABLE ? (
          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-small sm:text-base">
            <Link href="/vignettes" className="link font-extrabold">
              {t("vignettes.pageLink")}
            </Link>
            <Link href={`/data/${VIGNETTES_TABLE}`} className="link font-extrabold">
              {t("vignettes.dataLink")}
            </Link>
          </p>
        ) : undefined
      }
    />
  );
}

function GuidePage(props: Props) {
  return (
    <div className="container-page pt-5 sm:pt-8">
      <Suspense fallback={<div className="sheet h-96 p-4 motion-safe:animate-pulse" aria-hidden />}>
        <Article {...props} />
      </Suspense>
    </div>
  );
}

export default withMessages(["codes"], GuidePage);
