import { getTranslations } from "next-intl/server";
import { IconTile, LeafHeading } from "@/app/components/ui";
import { RowLimit } from "@/app/components/ui/RowLimit";
import type { VoyageZone } from "@/app/components/tools/VoyageGuide";
import { Link } from "@/i18n/navigation";
import { summarizeKinds } from "@/lib/starsea-kinds";

const COLLAPSED = 8;

export async function StarseaKinds({ zones }: { zones: VoyageZone[] }) {
  const t = await getTranslations("starsea");
  const kinds = summarizeKinds(zones);
  if (kinds.length === 0) return null;
  return (
    <section id="rewards" aria-labelledby="rewards-title" className="scroll-mt-24">
      <LeafHeading id="rewards-title" title={t("kindsTitle")} tone="starsea" variant="article" count={kinds.length} />
      <p className="mb-3 max-w-measure text-small">{t("kindsLead")}</p>
      <RowLimit total={kinds.length}>
        <ul className="grid gap-x-8 lg:grid-cols-2">
          {kinds.map((entry, at) => (
            <li
              key={entry.kindKey}
              {...(at >= COLLAPSED ? { "data-extra": "" } : {})}
              className="flex flex-col gap-1.5 border-b border-line py-3"
            >
              <h3 className="font-display text-lead font-extrabold">{entry.kind}</h3>
              {entry.specialties.length > 0 && (
                <ul className="grid grid-cols-2 gap-x-3 text-fine font-bold sm:flex sm:flex-wrap sm:gap-x-4 sm:text-small">
                  {entry.specialties.map((thing) => (
                    <li key={thing.href ?? thing.name} className="flex min-w-0 items-center gap-1.5 sm:inline-flex">
                      {thing.art && <IconTile entity={thing.art} size="xs" />}
                      {thing.href ? (
                        <Link href={thing.href} className="link tap">
                          {thing.name}
                        </Link>
                      ) : (
                        thing.name
                      )}
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-small text-muted">{entry.islets.join(", ")}</p>
            </li>
          ))}
        </ul>
      </RowLimit>
    </section>
  );
}
