import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Download, Images } from "lucide-react";
import { EmojiGrid } from "@/app/components/images/EmojiGrid";
import { IconGroup } from "@/app/components/images/IconGroup";
import { PageData } from "@/app/components/server/PageData";
import { SectionMark, buttonClasses } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { listEntities } from "@/lib/api";
import { backendGetShared, backendUrl } from "@/lib/backend";
import { entityHref } from "@/lib/entity-links";
import {
  iconGroups,
  neighborStickers,
  REACTIONS,
  YELLOW_EMOJIS,
  type IconEntry,
} from "@/lib/image-gallery";
import { localize } from "@/lib/localize";
import { pageMetadata } from "@/lib/seo";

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

export default async function ImagesPage() {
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
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/images"
        titleKey="images.title"
        descriptionKey="images.lead"
        kind="CollectionPage"
      />
      <div className="sheet section-starsea flex flex-col gap-6 p-3.5 sm:p-[1.625rem]">
        <header>
          <div className="flex items-center gap-2.5">
            <SectionMark
              tone="starsea"
              icon={Images}
              className="size-8 sm:size-9"
            />
            <h1>{t("title")}</h1>
          </div>
          <p className="mt-2 max-w-[68ch] text-small sm:text-base">
            {t("lead")}
          </p>
          <nav
            aria-label={t("sectionsLabel")}
            className="mt-4 flex flex-wrap gap-1.5"
          >
            {SECTIONS.map((id) => (
              <a
                key={id}
                href={`#${id}`}
                className="inline-flex min-h-8 items-center rounded-full border-2 border-line bg-chip px-3 text-fine font-extrabold hover:border-line-strong"
              >
                {t(`sections.${id}`)}
              </a>
            ))}
          </nav>
          <p className="mt-3 max-w-[68ch] text-small text-muted">
            {t("downloadNote")}
          </p>
        </header>

        <section
          id="emojis"
          aria-labelledby="emojis-title"
          className="scroll-mt-20"
        >
          <h2 id="emojis-title">{t("sections.emojis")}</h2>
          <p className="mt-1 mb-3 max-w-[68ch] text-small text-muted">
            {t("notes.emojis")}
          </p>
          <EmojiGrid tiles={YELLOW_EMOJIS} downloadLabel={download} />
        </section>

        <section
          id="stickers"
          aria-labelledby="stickers-title"
          className="scroll-mt-20"
        >
          <h2 id="stickers-title">{t("sections.stickers")}</h2>
          <p className="mt-1 mb-3 max-w-[68ch] text-small text-muted">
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
          <h2 id="reactions-title">{t("sections.reactions")}</h2>
          <p className="mt-1 mb-3 max-w-[68ch] text-small text-muted">
            {t("notes.reactions", { count: REACTIONS.length })}
          </p>
          <EmojiGrid tiles={REACTIONS} downloadLabel={download} />
        </section>

        <section
          id="banners"
          aria-labelledby="banners-title"
          className="scroll-mt-20"
        >
          <h2 id="banners-title">{t("sections.banners")}</h2>
          <p className="mt-1 mb-3 max-w-[68ch] text-small text-muted">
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
                      className={`${buttonClasses({ variant: "secondary", size: "sm" })} self-start`}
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
          <h2 id="icons-title">{t("sections.icons")}</h2>
          <p className="mt-1 mb-3 max-w-[68ch] text-small text-muted">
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
                  title={tAll(`kindsPlural.${group.kind}`)}
                  count={group.tiles.length}
                  initial={at === 0 ? group.tiles : undefined}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
