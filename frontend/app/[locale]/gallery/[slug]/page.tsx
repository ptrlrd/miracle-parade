import type { Metadata } from "next";
import { EntityRoute } from "@/app/components/entity/EntityRoute";
import { entityMetadata } from "@/app/components/entity/metadata";
import { getGalleryEntity } from "@/lib/api";
import { buildTimeSlugs } from "@/lib/site";

type Props = { params: Promise<{ locale: string; slug: string }> };

export const unstable_paramMatching = { slug: "blocking" };

export function generateStaticParams() {
  return buildTimeSlugs("slug");
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return entityMetadata(await getGalleryEntity(slug));
}

export default function GalleryEntryPage({ params }: Props) {
  return <EntityRoute lookup={params.then(({ slug }) => getGalleryEntity(slug))} />;
}
