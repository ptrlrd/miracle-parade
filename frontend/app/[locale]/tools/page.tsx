import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ListChecks } from "lucide-react";
import { DailyTracker } from "@/app/components/daily/DailyTracker";
import { LeafHeading, SectionMark } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { pageMetadata } from "@/lib/seo";

const MORE = [
  { href: "/calendar", key: "calendar" },
  { href: "/data", key: "data" },
  { href: "/guides/redeem-codes", key: "codes" },
  { href: "/account", key: "planet" },
] as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return pageMetadata("/tools", { title: t("daily.pageTitle"), description: t("daily.lead") });
}

export default async function ToolsPage() {
  const t = await getTranslations();
  return (
    <div className="container-page pt-5 sm:pt-8">
      <div className="sheet section-starsea flex flex-col gap-6 p-3.5 sm:p-[1.625rem]">
        <header>
          <div className="flex items-center gap-2.5">
            <SectionMark tone="action" icon={ListChecks} className="size-8 sm:size-9" />
            <h1>{t("daily.title")}</h1>
          </div>
          <p className="mt-2 max-w-[68ch] text-small sm:text-base">{t("daily.lead")}</p>
        </header>
        <DailyTracker />
        <section aria-labelledby="more-tools">
          <LeafHeading id="more-tools" title={t("daily.moreTitle")} variant="article" />
          <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {MORE.map((item) => (
              <li key={item.key}>
                <Link
                  href={item.href}
                  className="panel block h-full transition-transform duration-150 hover:-translate-y-0.5"
                >
                  <span className="font-display text-lead font-extrabold text-ink">
                    {t(`daily.more.${item.key}.title`)}
                  </span>
                  <span className="mt-1 block text-fine text-muted">
                    {t(`daily.more.${item.key}.body`)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
