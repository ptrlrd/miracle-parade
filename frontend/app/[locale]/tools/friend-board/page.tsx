import type { Metadata } from "next";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { getTranslations } from "next-intl/server";
import { PageData } from "@/app/components/server/PageData";
import { FriendBoard } from "@/app/components/tools/FriendBoard";
import { Link } from "@/i18n/navigation";
import { pageMetadata } from "@/lib/seo";
import { SharePage } from "@/app/components/share/SharePage";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("friendBoard");
  return pageMetadata("/tools/friend-board", { title: t("pageTitle"), description: t("lead") });
}

export default async function FriendBoardPage() {
  const t = await getTranslations();

  return (
    <>
      <PageData
        href="/tools/friend-board"
        titleKey="friendBoard.pageTitle"
        descriptionKey="friendBoard.lead"
        kind="WebApplication"
        parent={{ href: "/tools", nameKey: "toolsPage.title" }}
      />
      <PageBand
        crumb={{ href: "/tools", label: t("nav.tools") }}
        title={t("friendBoard.title")}
        lead={t("friendBoard.lead")}
        actions={<SharePage title={t("friendBoard.title")} />}
      >
        <p className="mt-1 text-small">
          <Link href="/tools/code-board" className="link">
            {t("codeBoard.fromFriends")}
          </Link>
        </p>
      </PageBand>
      <PageBody>
        <FriendBoard />
      </PageBody>
    </>
  );
}
