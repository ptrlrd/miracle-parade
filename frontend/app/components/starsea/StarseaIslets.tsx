import { IsletTile } from "@/app/components/starsea/IsletTile";
import type { VoyageZone } from "@/app/components/tools/VoyageGuide";
import { LeafHeading } from "@/app/components/ui";
import { getTranslations } from "next-intl/server";
import { VOYAGE_ART_URL } from "@/lib/site";

const shortName = (name: string) => name.replace(/ Islet$/, "");

export async function StarseaIslets({ zones }: { zones: VoyageZone[] }) {
  const t = await getTranslations("starsea");
  if (zones.length === 0) return null;
  return (
    <section id="islets" aria-labelledby="islets-title" className="scroll-mt-24">
      <LeafHeading id="islets-title" title={t("zonesTitle")} tone="starsea" variant="article" />
      <div className="flex flex-col gap-7">
        {zones.map((zone) => (
          <section key={zone.id} id={zone.id} aria-labelledby={`${zone.id}-title`} className="scroll-mt-24">
            <LeafHeading
              id={`${zone.id}-title`}
              as="h3"
              title={zone.title}
              tone="starsea"
              count={zone.islets.length}
            />
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
              {zone.islets.map((islet) =>
                islet.href ? (
                  <li key={islet.name} className="min-w-0">
                    <IsletTile
                      href={islet.href}
                      name={islet.name}
                      label={shortName(islet.name)}
                      kind={islet.kind}
                      zone={zone.id}
                      picture={VOYAGE_ART_URL && islet.id !== null ? `${VOYAGE_ART_URL}/islet-${islet.id}.webp` : undefined}
                    />
                  </li>
                ) : null,
              )}
            </ul>
          </section>
        ))}
      </div>
    </section>
  );
}
