import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Tag } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { pageMetadata } from "@/lib/seo";
import { HERO_TOOLS, TOOL_GROUPS, toolGroup } from "@/lib/tool-links";
import { PageData } from "@/app/components/server/PageData";
import { SharePage } from "@/app/components/share/SharePage";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { ToolIcon } from "@/app/components/tools/ToolIcon";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("toolsPage");
  return pageMetadata("/tools", { title: t("title"), description: t("lead") });
}

export default async function ToolsPage() {
  const t = await getTranslations("toolsPage");
  return (
    <>
      <PageData
        href="/tools"
        titleKey="toolsPage.title"
        descriptionKey="toolsPage.lead"
        kind="CollectionPage"
      />
      <PageBand title={t("title")} lead={t("lead")} actions={<SharePage title={t("title")} />} />
      <PageBody>
        <section aria-labelledby="tools-start">
          <h2 id="tools-start" className="mb-4 text-heading">
            {t("main")}
          </h2>
          <ul className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
            {HERO_TOOLS.map((tool) => (
              <li key={tool.key} className="min-w-0 border-t-2 border-ink">
                <Link href={tool.href} className="group/hero flex h-full flex-col gap-1.5 py-3 no-underline">
                  <ToolIcon art={tool.art} className="size-7 text-ink" />
                  <span className="block font-display text-lead leading-tight font-semibold text-ink group-hover/hero:underline sm:text-headline">
                    {t(`items.${tool.key}.title`)}
                  </span>
                  <span className="block text-small text-muted">{t(`items.${tool.key}.body`)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <div className="gap-x-10 sm:columns-2 lg:columns-3">
          {TOOL_GROUPS.map((group) => (
            <section key={group.key} aria-labelledby={`tools-${group.key}`} className="mb-7 break-inside-avoid sm:mb-8">
              <h2
                id={`tools-${group.key}`}
                className="mb-1 border-b border-line-strong pb-2 text-subhead font-semibold"
              >
                {t(`groups.${group.key}`)}
              </h2>
              <ul className="flex flex-col">
                {toolGroup(group.tools).map((tool) => (
                  <li key={tool.key} className="min-w-0 border-b border-line last:border-b-0">
                    <Link
                      href={tool.href}
                      className="group/tool flex min-h-11 items-center gap-3 px-1.5 py-2.5 no-underline hover:bg-peach"
                    >
                      <ToolIcon art={tool.art} className="size-6 flex-none text-ink" />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-display text-base leading-tight font-semibold text-ink group-hover/tool:underline">
                            {t(`items.${tool.key}.title`)}
                          </span>
                          {tool.key === "voyage" && <Tag>{t("items.voyage.label")}</Tag>}
                        </span>
                        <span className="mt-0.5 line-clamp-2 block text-fine text-muted">
                          {t(`items.${tool.key}.body`)}
                        </span>
                        {tool.key === "calls" && (
                          <span className="block text-fine text-muted">{t("callsKept")}</span>
                        )}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </PageBody>
    </>
  );
}
