import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import ChangeList from "@/app/components/shell/ChangeList";
import StubPage, { type PlannedItem } from "@/app/components/shell/StubPage";
import { listUpdates } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

const LATEST = 12;
const PLANNED = ["a", "b", "c"] as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return pageMetadata("/changelog", { title: t("nav.changelog"), description: t("stubs.changelog.lead") });
}

export default async function ChangelogPage() {
  const t = await getTranslations();
  const planned: PlannedItem[] = PLANNED.map((key) => ({
    title: t(`stubs.changelog.planned.${key}.title`),
    body: t(`stubs.changelog.planned.${key}.body`),
  }));
  const updates = await listUpdates({ limit: LATEST });
  return (
    <StubPage title={t("nav.changelog")} lead={t("stubs.changelog.lead")} planned={planned}>
      {updates.length > 0 && (
        <section aria-labelledby="latest-heading" className="mt-block sm:mt-10">
          <h2 id="latest-heading">{t("shell.latestChanges")}</h2>
          <div className="mt-3">
            <ChangeList updates={updates} />
          </div>
        </section>
      )}
    </StubPage>
  );
}
