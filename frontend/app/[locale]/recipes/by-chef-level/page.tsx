import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { TitleMark } from "@/app/components/icons/ArtMark";
import { ChefLevelSection } from "@/app/components/recipes/ChefLevelSection";
import { PageData } from "@/app/components/server/PageData";
import { JumpRow } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { getChefLevelGroups } from "@/lib/calculator-data";
import { CHEF_LEVELS_PATH, levelAnchor, levelRange } from "@/lib/chef-levels";
import { alternatesFor, clip, gameName, shareMeta, twitterCard } from "@/lib/seo";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const locale = (await getLocale()) as Locale;
  const [t, groups] = await Promise.all([getTranslations("chefLevels"), getChefLevelGroups(locale)]);
  const range = levelRange(groups);
  const game = gameName(locale);
  const count = groups.reduce((sum, group) => sum + group.dishes.length, 0);
  const title = range ? t("metaTitle", { game, ...range }) : t("metaTitlePlain", { game });
  const description = clip(range ? t("metaDescription", { game, count, ...range }) : t("lead"));
  const openGraph = shareMeta(locale, { title, description, href: CHEF_LEVELS_PATH });
  return {
    title: { absolute: title },
    description,
    alternates: alternatesFor(CHEF_LEVELS_PATH, locale),
    openGraph,
    twitter: twitterCard(openGraph.images),
  };
}

async function RecipesByChefLevelPage() {
  const locale = (await getLocale()) as Locale;
  const [t, groups] = await Promise.all([getTranslations(), getChefLevelGroups(locale)]);
  const game = gameName(locale);

  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href={CHEF_LEVELS_PATH}
        titleKey="chefLevels.title"
        descriptionKey="chefLevels.lead"
        kind="CollectionPage"
        parent={{ href: "/recipes", nameKey: "nav.recipes" }}
      />
      <div className="sheet section-recipes flex flex-col gap-4 p-3.5 sm:gap-5 sm:p-[1.625rem]">
        <header>
          <p className="text-fine">
            <Link href="/recipes" className="link">
              {t("nav.recipes")}
            </Link>
          </p>
          <div className="mt-1 flex items-center gap-2.5">
            <TitleMark name="pot" />
            <h1 className="min-w-0 break-words">{t("chefLevels.title")}</h1>
          </div>
          <p className="mt-2 max-w-measure text-small sm:text-base">{t("chefLevels.lead")}</p>
          <p className="mt-2 text-small">
            <Link href="/recipes#cook" className="link">
              {t("chefLevels.finderLink")}
            </Link>
          </p>
          <p className="mt-1 text-small">
            <Link href="/recipes#chef-levels" className="link">
              {t("chefLevels.overviewLink")}
            </Link>
          </p>
        </header>
        {groups.length === 0 ? (
          <p className="rounded-ctl bg-note px-3.5 py-2.5 font-bold">{t("recipeFinder.unavailable")}</p>
        ) : (
          <>
            <JumpRow
              label={t("chefLevels.jumpLabel")}
              chips={groups.map((group) => ({
                id: levelAnchor(group.level),
                label: group.level === null ? t("chefLevels.other") : t("chefLevels.jumpLevel", { level: group.level }),
                count: group.dishes.length,
              }))}
            />
            <div className="flex flex-col gap-4 sm:gap-5">
              {groups.map((group) => (
                <ChefLevelSection key={levelAnchor(group.level)} group={group} game={game} />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default withMessages(["studio"], RecipesByChefLevelPage);
