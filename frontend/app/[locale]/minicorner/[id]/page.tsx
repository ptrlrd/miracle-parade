import { Suspense, type ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { getSiteFormatter } from "@/i18n/server-format";
import { BlueprintActions } from "@/app/components/blueprints/BlueprintActions";
import { BlueprintComments } from "@/app/components/blueprints/BlueprintComments";
import { BlueprintImages } from "@/app/components/blueprints/BlueprintImages";
import { BlueprintGrid } from "@/app/components/blueprints/BlueprintGrid";
import { ByLine, FollowButton } from "@/app/components/blueprints/SocialParts";
import { BlueprintPicture, CopyBlueprintCode } from "@/app/components/blueprints/BlueprintParts";
import { IconTile, LeafHeading, SectionMark, Tag, buttonClasses } from "@/app/components/ui";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { resolveRefs } from "@/lib/api";
import {
  BLUEPRINTS_PATH,
  creatorHref,
  groupPieces,
  listPathFor,
  pieceKind,
  postPicture,
  tagNames,
  type Blueprint,
} from "@/lib/blueprints";
import { cn } from "@/lib/cn";
import { getBlueprint, getBlueprintTags } from "@/lib/blueprints-server";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { artSource } from "@/lib/placeholder-art";
import { absoluteUrl, alternatesFor, clip, fitTitle, GAME_NAME, jsonLd, localePath, shareMeta, twitterCard } from "@/lib/seo";
import { buildTimeSlugs } from "@/lib/site";
import type { Entity, EntityKind } from "@/types/game-data";

type Props = { params: Promise<{ locale: string; id: string }> };

export function generateStaticParams() {
  return buildTimeSlugs("id");
}

async function placeName(blueprint: Blueprint, locale: Locale): Promise<string> {
  const tags = await getBlueprintTags(locale);
  return tagNames(tags.places).get(blueprint.placeTags[0]) ?? "";
}

async function summarize(blueprint: Blueprint, locale: Locale): Promise<{ heading: string; description: string }> {
  if (blueprint.kind === "outfit") {
    const outfit = await getTranslations("outfitPosts");
    return {
      heading: outfit("metaHeading"),
      description: clip(blueprint.note || outfit("metaDescription", { count: blueprint.pieceCount })),
    };
  }
  const [t, place] = await Promise.all([getTranslations("blueprints"), placeName(blueprint, locale)]);
  const heading = place ? t("heading", { place }) : t("headingPlain");
  const description =
    blueprint.note ||
    (place
      ? t("metaDescription", { place, count: blueprint.pieceCount, code: blueprint.code })
      : t("metaDescriptionPlain", { count: blueprint.pieceCount, code: blueprint.code }));
  return { heading, description: clip(description) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const blueprint = await getBlueprint(id);
  if (!blueprint) return {};
  const locale = (await getLocale()) as Locale;
  const { heading, description } = await summarize(blueprint, locale);
  const { title, shown } = fitTitle(blueprint.title, heading);
  const href = `${BLUEPRINTS_PATH}/${blueprint.id}`;
  const share = shareMeta(locale, {
    title: shown,
    description,
    href,
    ...(blueprint.image
      ? { images: [{ url: blueprint.image.large, width: 1600, height: 1000, alt: blueprint.title }] }
      : blueprint.lookCard
        ? { images: [{ url: blueprint.lookCard, width: 1200, height: 630, alt: blueprint.title }] }
        : {}),
  });
  return {
    title,
    description,
    alternates: alternatesFor(href, locale),
    openGraph: {
      ...share,
      type: "article",
      publishedTime: `${blueprint.sharedOn}T00:00:00Z`,
    },
    twitter: twitterCard(share.images),
  };
}

function DetailSkeleton() {
  return (
    <div aria-hidden className="sheet p-3.5 sm:p-[1.625rem]">
      <div className="flex flex-col gap-4 motion-safe:animate-pulse">
        <div className="h-5 w-40 rounded-full bg-panel-edge" />
        <div className="h-10 w-72 max-w-full rounded-full bg-panel-edge" />
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="aspect-[16/10] rounded-ctl bg-panel" />
          <div className="h-72 rounded-[1.5rem] bg-panel" />
        </div>
      </div>
    </div>
  );
}

async function Detail({ params }: Props) {
  const { id } = await params;
  const blueprint = await getBlueprint(id);
  if (!blueprint) notFound();
  const locale = (await getLocale()) as Locale;
  const [t, nav, serverName, format, tags, entities, { heading, description }] = await Promise.all([
    getTranslations("blueprints"),
    getTranslations("nav"),
    getTranslations("server.names"),
    getSiteFormatter(),
    getBlueprintTags(locale),
    resolveRefs(
      blueprint.pieces.map((piece) => ({ kind: pieceKind(piece.ref) as EntityKind, id: piece.ref })),
    ).catch(() => [] as Entity[]),
    summarize(blueprint, locale),
  ]);
  const [seo, social, outfit] = await Promise.all([
    getTranslations("seo"),
    getTranslations("blueprintSocial"),
    getTranslations("outfitPosts"),
  ]);
  const isOutfit = blueprint.kind === "outfit";
  const listPath = listPathFor(blueprint.kind);
  const listName = isOutfit ? outfit("title") : t("title");
  const picture = postPicture(blueprint);
  const byId = new Map<string, Entity>(entities.map((entity) => [entity.id, entity]));
  const placeNames = tagNames(tags.places);
  const styleNames = tagNames(tags.styles);
  const places = blueprint.placeTags.flatMap((tag) => (placeNames.has(tag) ? [placeNames.get(tag)!] : []));
  const styles = blueprint.styleTags.flatMap((tag) => (styleNames.has(tag) ? [styleNames.get(tag)!] : []));
  const href = `${BLUEPRINTS_PATH}/${blueprint.id}`;
  const url = absoluteUrl(localePath(href, locale));
  const shared = format.dateTime(new Date(`${blueprint.sharedOn}T00:00:00Z`), {
    dateStyle: "long",
    timeZone: "UTC",
  });
  const groups = groupPieces(blueprint.pieces);

  const data = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { name: seo("home"), path: "/" },
        { name: t("title"), path: BLUEPRINTS_PATH },
        ...(isOutfit ? [{ name: listName, path: listPath }] : []),
        { name: blueprint.title, path: href },
      ].map((crumb, at) => ({
        "@type": "ListItem",
        position: at + 1,
        name: crumb.name,
        item: absoluteUrl(localePath(crumb.path, locale)),
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "CreativeWork",
      "@id": url,
      url,
      name: blueprint.title,
      headline: `${blueprint.title} - ${heading}`,
      description,
      inLanguage: HTML_LANG[locale],
      dateCreated: blueprint.sharedOn,
      ...(blueprint.images.length > 0
        ? { image: blueprint.images.map((image) => image.large) }
        : picture
          ? { image: picture.large }
          : {}),
      ...(blueprint.by
        ? {
            author: {
              "@type": "Person",
              name: blueprint.by.name,
              url: absoluteUrl(localePath(creatorHref(blueprint.by.handle), locale)),
            },
          }
        : {}),
      ...(blueprint.creator ? { creator: { "@type": "Person", name: blueprint.creator } } : {}),
      commentCount: blueprint.comments,
      ...(blueprint.remixSource
        ? { isBasedOn: absoluteUrl(localePath(`${BLUEPRINTS_PATH}/${blueprint.remixSource.id}`, locale)) }
        : {}),
      keywords: [...places, ...styles].join(", ") || undefined,
      interactionStatistic: {
        "@type": "InteractionCounter",
        interactionType: "https://schema.org/LikeAction",
        userInteractionCount: blueprint.likes,
      },
      isPartOf: { "@type": "CollectionPage", name: listName, url: absoluteUrl(localePath(listPath, locale)) },
      about: { "@type": "VideoGame", name: GAME_NAME, publisher: "HoYoverse" },
    },
  ];

  const facts: { label: string; value: ReactNode }[] = [
    ...(blueprint.server ? [{ label: t("server"), value: serverName(blueprint.server) }] : []),
    ...(blueprint.creator ? [{ label: t("creator"), value: blueprint.creator }] : []),
    { label: t("piecesLabel"), value: t("pieces", { count: blueprint.pieceCount }) },
    { label: t("sharedLabel"), value: <time dateTime={blueprint.sharedOn}>{shared}</time> },
  ];

  return (
    <article className="sheet section-furniture p-3.5 sm:p-[1.625rem]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(data) }} />
      <p className="text-fine">
        <Link href="/tools" className="link">
          {nav("tools")}
        </Link>
        <span aria-hidden className="px-1.5 text-muted">
          /
        </span>
        <Link href={BLUEPRINTS_PATH} className="link">
          {t("title")}
        </Link>
        {isOutfit && (
          <>
            <span aria-hidden className="px-1.5 text-muted">
              /
            </span>
            <Link href={listPath} className="link">
              {listName}
            </Link>
          </>
        )}
      </p>
      <header className="mt-1.5">
        <h1 className="break-words">{blueprint.title}</h1>
        {blueprint.by && (
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-small">
            <ByLine by={blueprint.by} />
            <FollowButton handle={blueprint.by.handle} />
          </div>
        )}
        {blueprint.remixSource && (
          <p className="mt-1.5 text-small">
            {t.rich("remixOf", {
              title: () => (
                <Link href={`${BLUEPRINTS_PATH}/${blueprint.remixSource!.id}`} className="link font-bold">
                  {blueprint.remixSource!.title}
                </Link>
              ),
            })}
          </p>
        )}
        {(places.length > 0 || styles.length > 0) && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {places.map((name) => (
              <span
                key={`p-${name}`}
                className="inline-flex items-center rounded-full border-2 border-snow bg-tile-green px-2.5 py-px text-fine font-extrabold whitespace-nowrap text-ink"
              >
                {name}
              </span>
            ))}
            {styles.map((name) => (
              <Tag key={`s-${name}`}>{name}</Tag>
            ))}
          </div>
        )}
      </header>

      <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-7">
        <div className="min-w-0">
          {blueprint.images.length > 0 ? (
            <BlueprintImages images={blueprint.images} title={blueprint.title} />
          ) : blueprint.lookCard ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={blueprint.lookCard}
              alt={t("pictureOf", { title: blueprint.title })}
              width={1200}
              height={630}
              decoding="async"
              fetchPriority="high"
              className="w-full rounded-ctl border-4 border-snow bg-panel-edge object-contain"
            />
          ) : (
            <BlueprintPicture image={null} title={blueprint.title} large />
          )}
          {blueprint.note && (
            <blockquote className="mt-4 max-w-measure rounded-ctl bg-note px-3.5 py-3 text-small break-words sm:text-base">
              <p className="text-fine font-extrabold text-muted">{t("noteFrom")}</p>
              <p className="mt-1 whitespace-pre-line">{blueprint.note}</p>
            </blockquote>
          )}
        </div>

        <aside aria-labelledby="blueprint-code" className="panel flex h-max flex-col gap-3">
          <LeafHeading
            id="blueprint-code"
            title={isOutfit ? outfit("heading") : heading}
            tone="furniture"
            className="mb-0"
          />
          {isOutfit ? (
            blueprint.look ? (
              <>
                <Link
                  href={`/tools/outfit-studio?l=${blueprint.look}`}
                  rel="nofollow"
                  prefetch={false}
                  className={cn(buttonClasses(), "min-h-11 self-start")}
                >
                  {outfit("openInStudio")}
                </Link>
                <p className="text-fine text-muted">{outfit("openInStudioHint")}</p>
              </>
            ) : (
              <p className="text-fine text-muted">{outfit("noLook")}</p>
            )
          ) : (
            <>
              <CopyBlueprintCode code={blueprint.code} className="self-start text-base" />
              <p className="text-fine text-muted">{t("howTo")}</p>
            </>
          )}
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 border-t-2 border-dotted border-line pt-3 text-small">
            {facts.map((fact) => (
              <div key={fact.label} className="contents">
                <dt className="font-extrabold">{fact.label}</dt>
                <dd className="min-w-0 break-words">{fact.value}</dd>
              </div>
            ))}
          </dl>
          <BlueprintActions id={blueprint.id} likes={blueprint.likes} kind={blueprint.kind} />
        </aside>
      </div>

      <section aria-labelledby="required" className="mt-8">
        <LeafHeading
          id="required"
          title={isOutfit ? outfit("wearing") : t("required")}
          tone="furniture"
          variant="article"
          count={blueprint.pieceCount}
        />
        {groups.length === 0 && (
          <p className="text-small text-muted">{isOutfit ? outfit("noPieces") : t("noPieces")}</p>
        )}
        {groups.map(({ group, pieces }) => {
          return (
            <div key={group} className="mt-4 first:mt-0">
              {!isOutfit && (
                <h3 className="mb-2 flex items-center gap-2 text-subhead">
                  <SectionMark tone="furniture" className="size-4" />
                  {t(`groups.${group}`)}
                </h3>
              )}
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(13rem,100%),1fr))] gap-2">
                {pieces.map((piece) => {
                  const entity = byId.get(piece.ref);
                  const name = entity ? localize(entity.name, locale) : t("unknownPiece");
                  const body = (
                    <>
                      <IconTile entity={entity ? artSource(entity) : undefined} size="md" label={name} />
                      <span className="min-w-0 flex-1 text-small leading-tight font-bold break-words">{name}</span>
                      <span className="flex-none rounded-full bg-paper px-2 text-fine font-extrabold tabular-nums">
                        {t("qty", { qty: piece.qty })}
                      </span>
                    </>
                  );
                  return (
                    <li key={piece.ref} className="min-w-0">
                      {entity ? (
                        <Link
                          href={entityHref(entity)}
                          className="flex h-full items-center gap-2 rounded-ctl bg-panel p-1.5 pr-2.5 text-ink transition-colors duration-150 hover:bg-panel-edge"
                        >
                          {body}
                        </Link>
                      ) : (
                        <span className="flex h-full items-center gap-2 rounded-ctl bg-panel p-1.5 pr-2.5 text-muted">
                          {body}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </section>

      {blueprint.remixes.length > 0 && (
        <section aria-labelledby="remixes" className="mt-8">
          <LeafHeading
            id="remixes"
            title={social("remixes")}
            tone="furniture"
            variant="article"
            count={blueprint.remixes.length}
          />
          <BlueprintGrid blueprints={blueprint.remixes} tags={tags} />
        </section>
      )}

      <BlueprintComments blueprintId={blueprint.id} ownerHandle={blueprint.by?.handle ?? null} />
    </article>
  );
}

export default function BlueprintPage(props: Props) {
  return (
    <div className="container-page pt-5 sm:pt-8">
      <Suspense fallback={<DetailSkeleton />}>
        <Detail {...props} />
      </Suspense>
    </div>
  );
}
