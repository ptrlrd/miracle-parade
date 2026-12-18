import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageData } from "@/app/components/server/PageData";
import { CodeBoard } from "@/app/components/tools/CodeBoard";
import { Link } from "@/i18n/navigation";
import { pageMetadata } from "@/lib/seo";
import { TitleMark } from "@/app/components/icons/ArtMark";
import { SharePage } from "@/app/components/share/SharePage";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("codeBoard");
  return pageMetadata("/tools/code-board", { title: t("pageTitle"), description: t("lead") });
}

async function CodeBoardPage() {
  const t = await getTranslations();

  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/tools/code-board"
        titleKey="codeBoard.pageTitle"
        descriptionKey="codeBoard.lead"
        kind="WebApplication"
        parent={{ href: "/tools", nameKey: "toolsPage.title" }}
      />
      <div className="sheet section-neighbors flex flex-col gap-4 p-3.5 sm:gap-5 sm:p-[1.625rem]">
        <header>
          <p className="text-fine">
            <Link href="/tools" className="link">
              {t("nav.tools")}
            </Link>
          </p>
          <div className="mt-1 flex items-center gap-2.5">
            <TitleMark name="megaphone" />
            <h1 className="min-w-0">{t("codeBoard.title")}</h1>
            <SharePage title={t("codeBoard.title")} className="ms-auto shrink-0" />
          </div>
          <p className="mt-2 max-w-measure text-small sm:text-base">{t("codeBoard.lead")}</p>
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
        </header>
        <CodeBoard />
      </div>
    </div>
  );
}

export default withMessages(["codeBoard"], CodeBoardPage);
