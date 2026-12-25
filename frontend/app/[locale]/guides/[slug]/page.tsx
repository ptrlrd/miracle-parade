import { withMessages } from "@/app/components/shell/withMessages";
import { PageSkeleton } from "@/app/components/shell/PageSkeleton";
import { ContentBoundary } from "@/app/components/server/ContentBoundary";
import { INLINE_CONTENT } from "@/lib/inline-content";
import type { Metadata } from "next";
import { GuideArticle, guideMetadata } from "@/app/components/guides/GuideArticle";
import { buildTimeSlugs } from "@/lib/site";

type Props = { params: Promise<{ locale: string; slug: string }> };

export const unstable_paramMatching = { slug: "blocking" };

export function generateStaticParams() {
  return buildTimeSlugs("slug");
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return guideMetadata(slug);
}

async function Article({ params }: Props) {
  const { slug } = await params;
  return <GuideArticle slug={slug} />;
}

function GuidePage(props: Props) {
  return (
    <ContentBoundary inline={INLINE_CONTENT} fallback={<PageSkeleton />}>
      <Article {...props} />
    </ContentBoundary>
  );
}

export default withMessages(["codes"], GuidePage);
