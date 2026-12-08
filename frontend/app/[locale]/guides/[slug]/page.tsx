import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { WrittenArticle, writtenMetadata } from "@/app/components/guides/WrittenArticle";
import { getGuide } from "@/lib/api";
import { buildTimeSlugs } from "@/lib/site";

type Props = { params: Promise<{ locale: string; slug: string }> };

export function generateStaticParams() {
  return buildTimeSlugs("slug");
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const guide = await getGuide(slug);
  if (!guide) return {};
  const t = await getTranslations();
  return writtenMetadata(guide, `/guides/${guide.slug}`, t("guides.titleSuffix"));
}

async function Article({ params }: Props) {
  const { slug } = await params;
  const guide = await getGuide(slug);
  if (!guide) notFound();
  const t = await getTranslations();
  const category = guide.category.value;
  return (
    <WrittenArticle
      page={guide}
      href={`/guides/${guide.slug}`}
      trail={[{ name: t("nav.guides"), path: "/guides" }]}
      tag={category && t(`guides.category.${category}`)}
      words={{ noBody: t("guides.noBody"), footer: t("guides.footer"), edit: t("guides.edit") }}
    />
  );
}

export default function GuidePage(props: Props) {
  return (
    <div className="container-page pt-5 sm:pt-8">
      <Suspense fallback={<div className="sheet h-96 p-4 motion-safe:animate-pulse" aria-hidden />}>
        <Article {...props} />
      </Suspense>
    </div>
  );
}
