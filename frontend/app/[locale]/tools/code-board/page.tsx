import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Megaphone } from "lucide-react";
import { PageData } from "@/app/components/server/PageData";
import { CodeBoard } from "@/app/components/tools/CodeBoard";
import { SectionMark } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("codeBoard");
  return pageMetadata("/tools/code-board", { title: t("pageTitle"), description: t("lead") });
}

export default async function CodeBoardPage() {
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
            <SectionMark tone="neighbors" icon={Megaphone} className="size-8 sm:size-9" />
            <h1>{t("codeBoard.title")}</h1>
          </div>
          <p className="mt-2 max-w-[68ch] text-small sm:text-base">{t("codeBoard.lead")}</p>
          <p className="mt-1 text-small">
            <Link href="/blueprints" className="link font-bold">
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
