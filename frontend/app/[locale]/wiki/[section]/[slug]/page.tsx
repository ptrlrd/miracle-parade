import { ContentBoundary } from "@/app/components/server/ContentBoundary";
import { PageSkeleton } from "@/app/components/shell/PageSkeleton";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { WrittenArticle, writtenMetadata } from "@/app/components/guides/WrittenArticle";
import { getCommunityPage, listCommunitySections } from "@/lib/api";
import { COMMUNITY_ROOT, communityPageHref, communitySectionHref } from "@/lib/community";

type Props = { params: Promise<{ locale: string; section: string; slug: string }> };

export const unstable_paramMatching = { section: "blocking", slug: "blocking" };

export function generateStaticParams() {
  return [{ section: "-", slug: "-" }];
}

async function sectionNameFor(slug: string, typed: string): Promise<string> {
  const listed = (await listCommunitySections()).find((section) => section.slug === slug);
  return listed?.name ?? typed;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { section, slug } = await params;
  const page = await getCommunityPage(section, slug);
  if (!page) return {};
  return writtenMetadata(
    page,
    communityPageHref(section, page.slug),
    await sectionNameFor(section, page.section),
  );
}

async function Article({ params }: Props) {
  const { section, slug } = await params;
  const page = await getCommunityPage(section, slug);
  if (!page) notFound();
  const [t, name] = await Promise.all([
    getTranslations(),
    sectionNameFor(section, page.section),
  ]);
  return (
    <WrittenArticle
      page={page}
      href={communityPageHref(section, page.slug)}
      trail={[
        { name: t("nav.wiki"), path: COMMUNITY_ROOT },
        { name, path: communitySectionHref(section) },
      ]}
      tag={t("guides.communityTag")}
      words={{ noBody: t("wiki.noBody"), footer: t("wiki.footer"), edit: t("wiki.edit") }}
    />
  );
}

export default function CommunityPagePage(props: Props) {
  return (
    <ContentBoundary fallback={<PageSkeleton />}>
      <Article {...props} />
    </ContentBoundary>
  );
}
