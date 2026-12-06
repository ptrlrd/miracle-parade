import { Suspense } from "react";
import { getLocale } from "next-intl/server";
import { BrowsePage, browseMetadata } from "@/app/components/browse/BrowsePage";
import { MyPlanetNote } from "@/app/components/planet/MyPlanetNote";
import type { Locale } from "@/i18n/locales";
import { listEntities } from "@/lib/api";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";

export const generateMetadata = () => browseMetadata("gallery");

export default async function GalleryPage() {
  const locale = (await getLocale()) as Locale;
  const planets = (await listEntities("planetoid", { locale }))
    .filter((p) => (p.extra ?? []).length > 0)
    .map((p) => ({
    id: p.id,
    name: localize(p.name, locale),
    href: entityHref(p),
  }));
  return (
    <>
      <div className="container-page pt-5 sm:pt-8">
        <Suspense fallback={null}>
          <MyPlanetNote planets={planets} />
        </Suspense>
      </div>
      <BrowsePage segment="gallery" />
    </>
  );
}
