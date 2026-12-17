import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { BlueprintGrid } from "@/app/components/blueprints/BlueprintGrid";
import { CreatorFollow } from "@/app/components/blueprints/CreatorFollow";
import { ProfilePanel } from "@/app/components/profile/ProfilePanel";
import { OwnerAvatarLink } from "@/app/components/profile/OwnerAvatarLink";
import { ProfileCharacter } from "@/app/components/profile/ProfileCharacter";
import { LeafHeading } from "@/app/components/ui";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { backendGetRecent } from "@/lib/backend";
import { BLUEPRINTS_PATH, collectionHref, creatorHref, type BlueprintPage } from "@/lib/blueprints";
import { getBlueprintTags, getCreatorPage } from "@/lib/blueprints-server";
import { showsCharacter } from "@/lib/profile-look";
import { getSiteFormatter } from "@/i18n/server-format";
import { absoluteUrl, alternatesFor, clip, jsonLd, localePath, shareMeta, twitterCard } from "@/lib/seo";

type Props = { params: Promise<{ locale: string; handle: string }> };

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

async function Creator({ params }: Props) {
  const { handle } = await params;
  const page = await getCreatorPage(handle);
  if (!page) notFound();
  const locale = (await getLocale()) as Locale;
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

  const crumb = (
    <p className="text-fine">
      <Link href={BLUEPRINTS_PATH} className="link">
        {tb("title")}
      </Link>
    </p>
  );
  const plain = (
    <>
      <header className="flex flex-col gap-2">
        {crumb}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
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
      <OwnerAvatarLink handle={page.creator.handle} />
      <ProfilePanel profile={page.creator} />
    </>
  );

  return (
    <article className="sheet section-furniture flex flex-col gap-6 p-3.5 sm:p-[1.625rem]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(data) }} />
      {showsCharacter(page.creator.wearing) ? (
        <ProfileCharacter
          wearing={page.creator.wearing}
          body={page.look}
          name={page.creator.name}
          crumb={crumb}
          plain={plain}
          beside={
            <>
              {identity}
              <OwnerAvatarLink handle={page.creator.handle} />
              <ProfilePanel profile={page.creator} without={["greeting"]} />
            </>
          }
        />
      ) : (
        plain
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
