import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { BlueprintGrid } from "@/app/components/blueprints/BlueprintGrid";
import { CreatorFollow } from "@/app/components/blueprints/CreatorFollow";
import { ProfilePanel } from "@/app/components/profile/ProfilePanel";
import { SAMPLE_WEARING } from "@/app/components/profile/ProfileCharacter";
import { PlanetHeader, PortraitCard, RoundPortrait, type SceneVariant } from "@/app/components/profile/ProfileScenes";
import { LeafHeading } from "@/app/components/ui";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { backendGetRecent } from "@/lib/backend";
import { BLUEPRINTS_PATH, collectionHref, creatorHref, type BlueprintPage } from "@/lib/blueprints";
import { getBlueprintTags, getCreatorPage } from "@/lib/blueprints-server";
import { getSiteFormatter } from "@/i18n/server-format";
import { absoluteUrl, alternatesFor, clip, jsonLd, localePath, shareMeta, twitterCard } from "@/lib/seo";

type Props = {
  params: Promise<{ locale: string; handle: string }>;
  searchParams: Promise<{ v?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { handle } = await params;
  const page = await getCreatorPage(handle);
  if (!page) return {};
  const locale = (await getLocale()) as Locale;
  const t = await getTranslations("blueprintSocial");
  const title = t("creatorTitle", { name: page.creator.name });
  const description = clip(page.creator.bio || t("creatorDescription", { name: page.creator.name, count: page.blueprints }));
  const href = creatorHref(page.creator.handle);
  const share = shareMeta(locale, { title, description, href });
  return {
    title,
    description,
    alternates: alternatesFor(href, locale),
    openGraph: { ...share, type: "profile" },
    twitter: twitterCard(share.images),
    ...(page.blueprints + page.outfits === 0 ? { robots: { index: false, follow: true } } : {}),
  };
}

async function Creator({ params, searchParams }: Props) {
  const { handle } = await params;
  const { v } = await searchParams;
  const variant = v === "a" || v === "b" || v === "c" ? (v as SceneVariant) : null;
  const page = await getCreatorPage(handle);
  if (!page) notFound();
  const locale = (await getLocale()) as Locale;
  const galaxyName = await getTranslations("galaxy");
  const [t, tb, outfit, tags, format, listed, outfits] = await Promise.all([
    getTranslations("blueprintSocial"),
    getTranslations("blueprints"),
    getTranslations("outfitPosts"),
    getBlueprintTags(locale),
    getSiteFormatter(),
    backendGetRecent<BlueprintPage>(`/api/editor/blueprints/list?creator=${page.creator.handle}&sort=new`),
    page.outfits > 0
      ? backendGetRecent<BlueprintPage>(
          `/api/editor/blueprints/list?creator=${page.creator.handle}&sort=new&kind=outfit`,
        )
      : null,
  ]);
  const href = creatorHref(page.creator.handle);
  const url = absoluteUrl(localePath(href, locale));
  const since = format.dateTime(new Date(`${page.since}T00:00:00Z`), { dateStyle: "long", timeZone: "UTC" });
  const data = {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    url,
    inLanguage: HTML_LANG[locale],
    mainEntity: {
      "@type": "Person",
      name: page.creator.name,
      alternateName: `@${page.creator.handle}`,
      description: page.creator.bio || undefined,
      interactionStatistic: [
        { "@type": "InteractionCounter", interactionType: "https://schema.org/FollowAction", userInteractionCount: page.followers },
        { "@type": "InteractionCounter", interactionType: "https://schema.org/WriteAction", userInteractionCount: page.blueprints },
      ],
    },
  };
  const stats = [
    { label: t("statBlueprints"), value: page.blueprints },
    { label: outfit("title"), value: page.outfits },
    { label: t("statLikes"), value: page.likes },
  ];

  const statsRow = (
    <dl className="flex flex-wrap gap-x-5 gap-y-1 text-small">
      {stats.map((stat) => (
        <div key={stat.label} className="flex items-baseline gap-1.5">
          <dt className="text-muted">{stat.label}</dt>
          <dd className="font-extrabold tabular-nums">{format.number(stat.value)}</dd>
        </div>
      ))}
    </dl>
  );
  const identity = (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h1 className="break-words">{page.creator.name}</h1>
          <p className="text-small text-muted">
            @{page.creator.handle} · {t("since", { date: since })}
          </p>
        </div>
        <CreatorFollow handle={page.creator.handle} followers={page.followers} className="ms-auto" />
      </div>
      {page.creator.greeting && <p className="max-w-measure text-base font-bold break-words">{page.creator.greeting}</p>}
      {page.creator.bio && <p className="max-w-measure text-small whitespace-pre-line sm:text-base">{page.creator.bio}</p>}
      {statsRow}
    </div>
  );

  return (
    <article className="sheet section-furniture flex flex-col gap-6 p-3.5 sm:p-[1.625rem]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(data) }} />
      {variant === "a" && (
        <>
          <p className="text-fine">
            <Link href={BLUEPRINTS_PATH} className="link">
              {tb("title")}
            </Link>
          </p>
          <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_2fr]">
            <PortraitCard wearing={SAMPLE_WEARING} name={page.creator.name} />
            <div className="flex min-w-0 flex-col gap-3">
              {identity}
              <ProfilePanel profile={page.creator} without={["greeting"]} />
            </div>
          </div>
        </>
      )}
      {variant === "b" && (
        <>
          <p className="text-fine">
            <Link href={BLUEPRINTS_PATH} className="link">
              {tb("title")}
            </Link>
          </p>
          <PlanetHeader
            wearing={SAMPLE_WEARING}
            name={page.creator.name}
            handle={page.creator.handle}
            greeting={page.creator.greeting}
            galaxy={page.creator.galaxy ? galaxyName(page.creator.galaxy) : undefined}
            planet={page.creator.planetName}
            action={<CreatorFollow handle={page.creator.handle} followers={page.followers} className="rounded-ctl bg-paper/85 px-3 py-1.5" />}
          />
          <div className="flex flex-col gap-2">
            {page.creator.bio && <p className="max-w-measure text-small whitespace-pre-line sm:text-base">{page.creator.bio}</p>}
            {statsRow}
          </div>
          <ProfilePanel profile={page.creator} without={["greeting", "place"]} />
        </>
      )}
      {variant !== "a" && variant !== "b" && (
        <>
          <header className="flex flex-col gap-2">
            <p className="text-fine">
              <Link href={BLUEPRINTS_PATH} className="link">
                {tb("title")}
              </Link>
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              {variant === "c" && <RoundPortrait wearing={SAMPLE_WEARING} name={page.creator.name} />}
              <div className="min-w-0">
                <h1 className="break-words">{page.creator.name}</h1>
                <p className="text-small text-muted">
                  @{page.creator.handle} · {t("since", { date: since })}
                </p>
              </div>
              <CreatorFollow handle={page.creator.handle} followers={page.followers} className="ms-auto" />
            </div>
            {page.creator.bio && <p className="max-w-measure text-small whitespace-pre-line sm:text-base">{page.creator.bio}</p>}
            {statsRow}
          </header>
          <ProfilePanel profile={page.creator} />
        </>
      )}

      <section aria-labelledby="creator-blueprints" className="flex flex-col gap-3">
        <LeafHeading id="creator-blueprints" title={t("theirBlueprints")} tone="furniture" count={listed?.total ?? 0} className="mb-0" />
        {listed && listed.items.length > 0 ? (
          <BlueprintGrid blueprints={listed.items} tags={tags} />
        ) : (
          <p className="text-small text-muted">{t("noBlueprintsYet")}</p>
        )}
      </section>

      {outfits && outfits.items.length > 0 && (
        <section aria-labelledby="creator-outfits" className="flex flex-col gap-3">
          <LeafHeading id="creator-outfits" title={outfit("title")} tone="furniture" count={outfits.total} className="mb-0" />
          <BlueprintGrid blueprints={outfits.items} tags={tags} />
        </section>
      )}

      {page.collections.length > 0 && (
        <section aria-labelledby="creator-collections" className="flex flex-col gap-3">
          <LeafHeading id="creator-collections" title={t("collections")} tone="furniture" count={page.collections.length} className="mb-0" />
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {page.collections.map((collection) => (
              <li key={collection.id} className="min-w-0">
                <Link
                  href={collectionHref(collection.id)}
                  className="tile flex h-full flex-col gap-2 p-2.5 text-ink hover:bg-panel-edge"
                >
                  {collection.cover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={collection.cover} alt="" loading="lazy" className="aspect-[16/10] w-full rounded-ctl bg-panel-edge object-cover" />
                  ) : (
                    <span aria-hidden className="aspect-[16/10] w-full rounded-ctl bg-panel-edge" />
                  )}
                  <span className="text-subhead break-words">{collection.title}</span>
                  <span className="text-fine text-muted tabular-nums">{t("collectionCount", { count: collection.count })}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}

export default function CreatorPage(props: Props) {
  return (
    <div className="container-page pt-5 sm:pt-8">
      <Suspense fallback={<div aria-hidden className="sheet h-96 motion-safe:animate-pulse" />}>
        <Creator {...props} />
      </Suspense>
    </div>
  );
}
