import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PlanetSharePage } from "@/app/components/tools/PlanetGallery";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("planetGallery");
  return { title: t("title"), robots: { index: false, follow: false } };
}

export default async function PlanetShareRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  return (
    <div className="container-page pt-5 sm:pt-8">
      <div className="sheet section-starsea p-3.5 sm:p-[1.625rem]">
        <PlanetSharePage id={id} />
      </div>
    </div>
  );
}
