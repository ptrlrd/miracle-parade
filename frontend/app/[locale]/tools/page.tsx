import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ArrowRight, Wrench } from "lucide-react";
import { ToolCard } from "@/app/components/tools/ToolCard";
import { SectionMark } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { pageMetadata } from "@/lib/seo";
import { MAIN_TOOL as MAIN, OTHER_TOOLS as OTHERS } from "@/lib/tool-links";
import { PageData } from "@/app/components/server/PageData";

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
      <div className="sheet section-starsea flex flex-col gap-5 p-3.5 sm:p-[1.625rem]">
        <header>
          <div className="flex items-center gap-2.5">
            <SectionMark tone="action" icon={Wrench} className="size-8 sm:size-9" />
            <h1>{t("title")}</h1>
          </div>
          <p className="mt-2 max-w-[68ch] text-small sm:text-base">{t("lead")}</p>
        </header>
        <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          <li className="sm:col-span-2 lg:col-span-3">
            <Link
              href={MAIN.href}
              className="panel flex h-full items-center gap-3.5 transition-transform duration-150 hover:-translate-y-0.5 sm:gap-5 sm:p-5"
            >
              <SectionMark tone="action" icon={MAIN.icon} className="size-12 sm:size-16" />
              <span className="min-w-0 flex-1">
                <span className="block text-fine font-extrabold text-muted">{t("main")}</span>
                <span className="block font-display text-heading font-extrabold text-ink">
                  {t(`items.${MAIN.key}.title`)}
                </span>
                <span className="mt-1 block max-w-[60ch] text-small text-muted sm:text-base">
                  {t(`items.${MAIN.key}.body`)}
                </span>
              </span>
              <span
                aria-hidden
                className="flex size-10 flex-none items-center justify-center rounded-full bg-action text-action-ink"
              >
                <ArrowRight className="size-5" strokeWidth={2.6} />
              </span>
            </Link>
          </li>
          {OTHERS.map((item) => (
            <li key={item.key}>
              <ToolCard
                tool={item}
                title={t(`items.${item.key}.title`)}
                body={t(`items.${item.key}.body`)}
                label={item.key === "voyage" ? t("items.voyage.label") : undefined}
              />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
