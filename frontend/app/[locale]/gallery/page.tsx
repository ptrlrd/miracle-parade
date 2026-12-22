import { Suspense } from "react";
import { getLocale } from "next-intl/server";
import { BrowsePage, browseMetadata } from "@/app/components/browse/BrowsePage";
import { GalleryJumpBar, GalleryRules } from "@/app/components/gallery/GalleryRules";
import { MyPlanetNote } from "@/app/components/planet/MyPlanetNote";
import type { Locale } from "@/i18n/locales";
import { listEntities } from "@/lib/api";
import { localize } from "@/lib/localize";

export const generateMetadata = () => browseMetadata("gallery");

export default async function GalleryPage() {
  const locale = (await getLocale()) as Locale;
  const planets = (await listEntities("planetoid", { locale }))
    .filter((p) => (p.extra ?? []).length > 0)
    .map((p) => ({
    id: p.id,
    slug: p.slug,
    name: localize(p.name, locale),
  }));
  return (
    <>
      <BrowsePage
        segment="gallery"
        jump={
          <Suspense fallback={<div aria-hidden className="h-[45px] border-b border-line" />}>
            <GalleryJumpBar />
          </Suspense>
        }
        showcase={
          <Suspense fallback={<div aria-hidden className="h-[52px]" />}>
            <MyPlanetNote planets={planets} />
          </Suspense>
        }
      />
      <Suspense fallback={null}>
        <GalleryRules />
      </Suspense>
    </>
  );
}
