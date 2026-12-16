import { getLocale, getTranslations } from "next-intl/server";
import { BlueprintGrid } from "@/app/components/blueprints/BlueprintGrid";
import { LeafHeading } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { BLUEPRINTS_PATH } from "@/lib/blueprints";
import { getBlueprintPicks, getBlueprintTags } from "@/lib/blueprints-server";

export async function BlueprintPicks({ limit = 6, more = false }: { limit?: number; more?: boolean }) {
  const locale = (await getLocale()) as Locale;
  const [t, picks, tags] = await Promise.all([
    getTranslations("blueprintSocial"),
    getBlueprintPicks(),
    getBlueprintTags(locale),
  ]);
  if (picks.length === 0) return null;
  return (
    <section aria-labelledby="blueprint-picks" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <LeafHeading id="blueprint-picks" title={t("topThisWeek")} tone="furniture" className="mb-0" />
        {more && (
          <Link href={`${BLUEPRINTS_PATH}?sort=trending`} rel="nofollow" className="link text-small font-bold">
            {t("seeTrending")}
          </Link>
        )}
      </div>
      <BlueprintGrid blueprints={picks.slice(0, limit)} tags={tags} />
    </section>
  );
}
