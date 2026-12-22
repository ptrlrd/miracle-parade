import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageData } from "@/app/components/server/PageData";
import { CodeBoard } from "@/app/components/tools/CodeBoard";
import { Link } from "@/i18n/navigation";
import { pageMetadata } from "@/lib/seo";
import { SharePage } from "@/app/components/share/SharePage";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("codeBoard");
  return pageMetadata("/tools/code-board", { title: t("pageTitle"), description: t("lead") });
}

async function CodeBoardPage() {
  const t = await getTranslations();

  return (
    <>
      <PageData
        href="/tools/code-board"
        titleKey="codeBoard.pageTitle"
        descriptionKey="codeBoard.lead"
        kind="WebApplication"
        parent={{ href: "/tools", nameKey: "toolsPage.title" }}
      />
      <PageBand
        crumb={{ href: "/tools", label: t("nav.tools") }}
        title={t("codeBoard.title")}
        lead={t("codeBoard.lead")}
        actions={<SharePage title={t("codeBoard.title")} />}
      >
        <p className="mt-1 text-small">
          <Link href="/minicorner" className="link font-bold">
            {t("codeBoard.toLibrary")}
          </Link>
        </p>
        <p className="mt-1 text-small">
          <Link href="/tools/friend-board" className="link">
            {t("codeBoard.toFriends")}
          </Link>
        </p>
      </PageBand>
      <PageBody>
        <CodeBoard />
      </PageBody>
    </>
  );
}

export default withMessages(["codeBoard"], CodeBoardPage);
