import { Suspense } from "react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { BlueprintGrid } from "@/app/components/blueprints/BlueprintGrid";
import { PrivateCollection } from "@/app/components/blueprints/PrivateCollection";
import { ByLine } from "@/app/components/blueprints/SocialParts";
import { LeafHeading } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { BLUEPRINTS_PATH, collectionHref } from "@/lib/blueprints";
import { getBlueprintTags, getCollection } from "@/lib/blueprints-server";
import { alternatesFor, clip, shareMeta, twitterCard } from "@/lib/seo";

type Props = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const collection = await getCollection(id);
  const t = await getTranslations("blueprintSocial");
  if (!collection) return { title: t("collection"), robots: { index: false, follow: false } };
  const locale = (await getLocale()) as Locale;
  const href = collectionHref(collection.id);
  const description = clip(
    collection.note ||
      t("collectionDescription", { title: collection.title, count: collection.count, name: collection.by?.name ?? "" }),
  );
  const cover = collection.blueprints.find((each) => each.image)?.image;
  const share = shareMeta(locale, {
    title: collection.title,
    description,
    href,
    ...(cover ? { images: [{ url: cover.large, width: 1600, height: 1000, alt: collection.title }] } : {}),
  });
  return {
    title: collection.title,
    description,
    alternates: alternatesFor(href, locale),
    openGraph: share,
    twitter: twitterCard(share.images),
    robots: { index: false, follow: true },
  };
}

async function Collection({ params }: Props) {
  const { id } = await params;
  const locale = (await getLocale()) as Locale;
  const [collection, t, tb, tags] = await Promise.all([
    getCollection(id),
    getTranslations("blueprintSocial"),
    getTranslations("blueprints"),
    getBlueprintTags(locale),
  ]);
  if (!collection) return <PrivateCollection id={id} tags={tags} />;
  return (
    <article className="sheet section-furniture flex flex-col gap-4 p-3.5 sm:p-[1.625rem]">
      <header className="flex flex-col gap-1.5">
        <p className="text-fine">
          <Link href={BLUEPRINTS_PATH} className="link">
            {tb("title")}
          </Link>
        </p>
        <h1 className="break-words">{collection.title}</h1>
        <p className="flex flex-wrap gap-x-3 text-small text-muted">
          <ByLine by={collection.by} />
          <span className="tabular-nums">{t("collectionCount", { count: collection.count })}</span>
        </p>
        {collection.note && <p className="max-w-measure text-small sm:text-base">{collection.note}</p>}
      </header>
      <section aria-labelledby="collection-items" className="flex flex-col gap-3">
        <LeafHeading id="collection-items" title={tb("title")} tone="furniture" className="sr-only" />
        {collection.blueprints.length > 0 ? (
          <BlueprintGrid blueprints={collection.blueprints} tags={tags} />
        ) : (
          <p className="text-small text-muted">{t("emptyCollection")}</p>
        )}
      </section>
    </article>
  );
}

export default function CollectionPage(props: Props) {
  return (
    <div className="container-page pt-5 sm:pt-8">
      <Suspense fallback={<div aria-hidden className="sheet h-96 motion-safe:animate-pulse" />}>
        <Collection {...props} />
      </Suspense>
    </div>
  );
}
