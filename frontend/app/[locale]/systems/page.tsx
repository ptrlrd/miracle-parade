import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageData } from "@/app/components/server/PageData";
import { Link } from "@/i18n/navigation";
import { listGuides } from "@/lib/api";
import { listDataTables } from "@/lib/data-tables";
import { pageMetadata } from "@/lib/seo";
import { inListedOrder, loadedOrNone, SYSTEMS } from "@/lib/systems";
import { ArtMark, TitleMark } from "@/app/components/icons/ArtMark";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return pageMetadata("/systems", { title: t("nav.systems"), description: t("systems.lead") });
}

export default async function SystemsPage() {
  const [t, tables, guides] = await Promise.all([
    getTranslations(),
    loadedOrNone(listDataTables),
    loadedOrNone(listGuides),
  ]);
  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/systems"
        titleKey="nav.systems"
        descriptionKey="systems.lead"
        kind="CollectionPage"
      />
      <div className="sheet section-starsea flex flex-col gap-5 p-3.5 sm:p-[1.625rem]">
        <header>
          <div className="flex items-center gap-2.5">
            <TitleMark name="systems" />
            <h1>{t("nav.systems")}</h1>
          </div>
          <p className="mt-2 max-w-measure text-small sm:text-base">{t("systems.lead")}</p>
        </header>
        <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {SYSTEMS.map((system) => {
            const tableCount = inListedOrder(system.tables, tables, (table) => table.key).length;
            const guideCount = inListedOrder(system.guides, guides, (guide) => guide.slug).length;
            const counts = [
              tableCount > 0 && t("systems.count.tables", { count: tableCount }),
              guideCount > 0 && t("systems.count.guides", { count: guideCount }),
              system.tools.length > 0 && t("systems.count.tools", { count: system.tools.length }),
            ].filter((count) => count !== false);
            return (
              <li key={system.slug}>
                <Link
                  href={`/systems/${system.slug}`}
                  className="group/system panel flex h-full items-start gap-3 transition-transform duration-150 hover:-translate-y-0.5"
                >
                  <ArtMark
                    name={system.art}
                    className="size-12 motion-safe:transition-transform motion-safe:duration-150 group-hover/system:-rotate-3"
                  />
                  <span className="min-w-0">
                    <span className="block font-display text-lead font-extrabold text-ink">
                      {t(`systems.items.${system.slug}.name`)}
                    </span>
                    <span className="mt-1 block text-fine text-muted">
                      {t(`systems.items.${system.slug}.blurb`)}
                    </span>
                    {counts.length > 0 && (
                      <span className="mt-1.5 block text-fine font-bold text-muted tabular-nums">
                        {counts.join(" · ")}
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
