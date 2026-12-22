import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Download } from "lucide-react";
import { EmojiGrid } from "@/app/components/images/EmojiGrid";
import { IconGroup } from "@/app/components/images/IconGroup";
import { PageData } from "@/app/components/server/PageData";
import { JumpRow, LeafHeading } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { listEntities } from "@/lib/api";
import { backendGetShared, backendUrl } from "@/lib/backend";
import { entityHref } from "@/lib/entity-links";
import {
  iconGroups,
  INTERFACE_GROUP,
  neighborStickers,
  REACTIONS,
  YELLOW_EMOJIS,
  type IconEntry,
} from "@/lib/image-gallery";
import { localize } from "@/lib/localize";
import { pageMetadata } from "@/lib/seo";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("images");
  return pageMetadata("/images", { title: t("title"), description: t("lead") });
}

const SECTIONS = [
  "emojis",
  "stickers",
  "reactions",
  "banners",
  "icons",
] as const;

const SERVER_RENDERED_TILES = 24;

async function loadIcons(locale: Locale): Promise<IconEntry[]> {
  if (!backendUrl()) return [];
  try {
    return (
      (await backendGetShared<IconEntry[]>(`/api/icons?lang=${locale}`)) ?? []
    );
  } catch {
    return [];
  }
}

async function ImagesPage() {
  const locale = (await getLocale()) as Locale;
  const [t, tAll, banners, icons] = await Promise.all([
    getTranslations("images"),
    getTranslations(),
    listEntities("banner", { locale }),
    loadIcons(locale),
  ]);
  const groups = iconGroups(icons);
  const shownBanners = banners.filter((banner) => banner.icon);
  const download = t("download");
  return (
    <>
      <PageData
        href="/images"
        titleKey="images.title"
        descriptionKey="images.lead"
        kind="CollectionPage"
      />
      <PageBand tone="section-starsea" title={t("title")} lead={t("lead")} />
      <PageBody>
        <JumpRow label={t("jump")} chips={SECTIONS.map((id) => ({ id, label: t(`sections.${id}`) }))} />

        <section
          id="emojis"
          aria-labelledby="emojis-title"
          className="scroll-mt-20"
        >
          <LeafHeading id="emojis-title" title={t("sections.emojis")} tone="starsea" variant="article" />
          <p className="mb-3 max-w-measure text-small text-muted">
            {t("notes.emojis")}
          </p>
          <EmojiGrid tiles={YELLOW_EMOJIS} downloadLabel={download} />
          <p className="mt-3 max-w-measure text-small text-muted">{t("downloadNote")}</p>
        </section>

        <section
          id="stickers"
          aria-labelledby="stickers-title"
          className="scroll-mt-20"
        >
          <LeafHeading id="stickers-title" title={t("sections.stickers")} tone="starsea" variant="article" />
          <p className="mb-3 max-w-measure text-small text-muted">
            {t("notes.stickers")}
          </p>
          <EmojiGrid
            tiles={neighborStickers((number) => t("sticker", { number }))}
            downloadLabel={download}
          />
        </section>

        <section
          id="reactions"
          aria-labelledby="reactions-title"
          className="scroll-mt-20"
        >
          <LeafHeading id="reactions-title" title={t("sections.reactions")} tone="starsea" variant="article" />
          <p className="mb-3 max-w-measure text-small text-muted">
            {t("notes.reactions", { count: REACTIONS.length })}
          </p>
          <EmojiGrid tiles={REACTIONS} downloadLabel={download} />
        </section>

        <section
          id="banners"
          aria-labelledby="banners-title"
          className="scroll-mt-20"
        >
          <LeafHeading id="banners-title" title={t("sections.banners")} tone="starsea" variant="article" />
          <p className="mb-3 max-w-measure text-small text-muted">
            {t("notes.banners")}
          </p>
          {shownBanners.length === 0 ? (
            <p className="text-muted">{t("empty")}</p>
          ) : (
            <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {shownBanners.map((banner) => {
                const name = localize(banner.name, locale);
                return (
                  <li
                    key={banner.id}
                    className="panel flex min-w-0 flex-col gap-2 p-2.5"
                  >
                    <Link
                      href={entityHref(banner)}
                      className="flex flex-col gap-2 hover:underline"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={banner.icon}
                        alt=""
                        width={1600}
                        height={900}
                        loading="lazy"
                        decoding="async"
                        className="aspect-video w-full rounded-ctl object-cover"
                      />
                      <span className="font-display text-subhead font-extrabold text-ink">
                        {name}
                      </span>
                    </Link>
                    <a
                      href={banner.icon}
                      download={`petit-planet-${banner.slug}.webp`}
                      target="_blank"
                      rel="noopener"
                      aria-label={`${download}: ${name}`}
                      className="link inline-flex min-h-11 items-center gap-1.5 self-start text-small font-extrabold"
                    >
                      <Download
                        className="size-4"
                        strokeWidth={2.4}
                        aria-hidden
                      />
                      {download}
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section
          id="icons"
          aria-labelledby="icons-title"
          className="scroll-mt-20"
        >
          <LeafHeading id="icons-title" title={t("sections.icons")} tone="starsea" variant="article" />
          <p className="mb-3 max-w-measure text-small text-muted">
            {t("notes.icons")}
          </p>
          {groups.length === 0 ? (
            <p className="text-muted">{t("empty")}</p>
          ) : (
            <div className="flex flex-col gap-2.5">
              {groups.map((group, at) => (
                <IconGroup
                  key={group.kind}
                  kind={group.kind}
                  title={group.kind === INTERFACE_GROUP ? t("sections.interface") : tAll(`kindsPlural.${group.kind}`)}
                  count={group.tiles.length}
                  initial={at === 0 || group.tiles.length <= SERVER_RENDERED_TILES ? group.tiles : undefined}
                  open={at === 0}
                />
              ))}
            </div>
          )}
        </section>
      </PageBody>
    </>
  );
}

export default withMessages(["images"], ImagesPage);
