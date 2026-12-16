import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LeafHeading, Tag } from "@/app/components/ui";
import type { LeafTone } from "@/app/components/ui/section";
import { Link } from "@/i18n/navigation";
import { pageMetadata } from "@/lib/seo";
import { HERO_TOOLS, TOOL_GROUPS, toolGroup } from "@/lib/tool-links";
import { PageData } from "@/app/components/server/PageData";
import { ArtMark, TitleMark } from "@/app/components/icons/ArtMark";
import { SharePage } from "@/app/components/share/SharePage";

const GROUP_TONE: Record<(typeof TOOL_GROUPS)[number]["key"], LeafTone> = {
  today: "action",
  plan: "furniture",
  collect: "gallery",
  community: "neighbors",
  reference: "recipes",
};

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("toolsPage");
  return pageMetadata("/tools", { title: t("title"), description: t("lead") });
}

export default async function ToolsPage() {
  const t = await getTranslations("toolsPage");
  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/tools"
        titleKey="toolsPage.title"
        descriptionKey="toolsPage.lead"
        kind="CollectionPage"
      />
      <div className="sheet section-starsea flex flex-col gap-7 p-3.5 sm:gap-9 sm:p-[1.625rem]">
        <header>
          <div className="flex items-center gap-2.5">
            <TitleMark name="tools" />
            <h1 className="min-w-0">{t("title")}</h1>
            <SharePage title={t("title")} className="ms-auto shrink-0" />
          </div>
          <p className="mt-2 max-w-measure text-small sm:text-base">{t("lead")}</p>
        </header>

        <section aria-labelledby="tools-start">
          <LeafHeading id="tools-start" title={t("main")} tone="action" />
          <ul className="grid grid-cols-2 gap-2.5 sm:gap-3.5 lg:grid-cols-4">
            {HERO_TOOLS.map((tool) => (
              <li key={tool.key} className="min-w-0">
                <Link
                  href={tool.href}
                  className="group/hero panel flex h-full flex-col gap-2.5 p-3.5! motion-safe:transition-transform motion-safe:duration-150 motion-safe:hover:-translate-y-0.5 sm:gap-3 sm:p-5!"
                >
                  <ArtMark
                    name={tool.art}
                    className="size-16 motion-safe:transition-transform motion-safe:duration-150 group-hover/hero:-rotate-3 sm:size-24"
                  />
                  <span className="block font-display text-lead leading-tight font-extrabold text-ink sm:text-headline">
                    {t(`items.${tool.key}.title`)}
                  </span>
                  <span className="block text-fine text-muted sm:text-small">
                    {t(`items.${tool.key}.body`)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <div className="gap-x-8 sm:columns-2 lg:columns-3">
          {TOOL_GROUPS.map((group) => (
            <section
              key={group.key}
              aria-labelledby={`tools-${group.key}`}
              className="mb-7 break-inside-avoid sm:mb-8"
            >
              <LeafHeading
                id={`tools-${group.key}`}
                title={t(`groups.${group.key}`)}
                tone={GROUP_TONE[group.key]}
                className="mb-1.5"
              />
              <ul className="flex flex-col">
                {toolGroup(group.tools).map((tool) => (
                  <li key={tool.key} className="min-w-0">
                    <Link
                      href={tool.href}
                      className="group/tool -mx-1.5 flex items-center gap-3 rounded-ctl px-1.5 py-2 transition-colors duration-150 hover:bg-panel"
                    >
                      <ArtMark name={tool.art} className="size-11 flex-none" />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-display text-base leading-tight font-extrabold text-ink group-hover/tool:underline">
                            {t(`items.${tool.key}.title`)}
                          </span>
                          {tool.key === "voyage" && <Tag>{t("items.voyage.label")}</Tag>}
                        </span>
                        <span className="mt-0.5 line-clamp-2 block text-fine text-muted">
                          {t(`items.${tool.key}.body`)}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
