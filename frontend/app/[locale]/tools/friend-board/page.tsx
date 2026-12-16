import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageData } from "@/app/components/server/PageData";
import { FriendBoard } from "@/app/components/tools/FriendBoard";
import { Link } from "@/i18n/navigation";
import { pageMetadata } from "@/lib/seo";
import { TitleMark } from "@/app/components/icons/ArtMark";
import { SharePage } from "@/app/components/share/SharePage";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("friendBoard");
  return pageMetadata("/tools/friend-board", { title: t("pageTitle"), description: t("lead") });
}

export default async function FriendBoardPage() {
  const t = await getTranslations();

  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/tools/friend-board"
        titleKey="friendBoard.pageTitle"
        descriptionKey="friendBoard.lead"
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
            <TitleMark name="friend" />
            <h1 className="min-w-0">{t("friendBoard.title")}</h1>
            <SharePage title={t("friendBoard.title")} className="ms-auto shrink-0" />
          </div>
          <p className="mt-2 max-w-measure text-small sm:text-base">{t("friendBoard.lead")}</p>
          <p className="mt-1 text-small">
            <Link href="/tools/code-board" className="link">
              {t("codeBoard.fromFriends")}
            </Link>
          </p>
        </header>
        <FriendBoard />
      </div>
    </div>
  );
}
