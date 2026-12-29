import { ContentBoundary } from "@/app/components/server/ContentBoundary";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { BlueprintGrid } from "@/app/components/blueprints/BlueprintGrid";
import { PrivateCollection } from "@/app/components/blueprints/PrivateCollection";
import { ByLine } from "@/app/components/blueprints/SocialParts";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import type { Locale } from "@/i18n/locales";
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
    <>
      <PageBand
        crumb={{ href: BLUEPRINTS_PATH, label: tb("title") }}
        title={<span className="break-words">{collection.title}</span>}
        lead={collection.note || undefined}
      >
        <p className="mt-3 flex flex-wrap gap-x-3 text-small text-muted">
          <ByLine by={collection.by} />
          <span className="tabular-nums">{t("collectionCount", { count: collection.count })}</span>
        </p>
      </PageBand>
      <PageBody>
        <section aria-labelledby="collection-items" className="flex flex-col gap-3">
          <h2 id="collection-items" className="sr-only">
            {tb("title")}
          </h2>
          {collection.blueprints.length > 0 ? (
            <BlueprintGrid blueprints={collection.blueprints} tags={tags} />
          ) : (
            <p className="text-small text-muted">{t("emptyCollection")}</p>
          )}
        </section>
      </PageBody>
    </>
  );
}

export default function CollectionPage(props: Props) {
  return (
    <ContentBoundary fallback={<div aria-hidden className="min-h-svh motion-safe:animate-pulse" />}>
      <Collection {...props} />
    </ContentBoundary>
  );
}
