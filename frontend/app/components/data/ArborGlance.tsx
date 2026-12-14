import { getTranslations } from "next-intl/server";
import { Sprout, TreeDeciduous } from "lucide-react";
import { LeafHeading } from "@/app/components/ui";
import type { ArborGlance as Glance, UnlockGroup } from "@/lib/luca-arbor-glance";

function groupTitle(group: UnlockGroup, labels: Record<"fruit" | "ecology", string>): string {
  return group.kind === "node" ? group.name : labels[group.kind];
}

export async function ArborGlance({ glance, lang }: { glance: Glance; lang: string }) {
  const t = await getTranslations("lucaArbor");
  const format = new Intl.NumberFormat(lang);
  const stats = [
    { value: format.format(glance.levels), label: t("glanceLevels") },
    { value: format.format(glance.luca), label: t("glanceLuca", { currency: glance.currency ?? t("luca") }) },
    { value: `+${format.format(glance.farmPlots)}`, label: t("glanceFarmPlots") },
    { value: `+${format.format(glance.neighborSlots)}`, label: t("glanceNeighbors") },
    { value: format.format(glance.fruitSlots), label: t("glanceFruitSlots") },
    { value: format.format(glance.lucasprouts), label: t("glanceLucasprouts") },
  ];
  const kinds = { fruit: t("kindFruits"), ecology: t("kindEcology") };

  return (
    <>
      <section aria-labelledby="arbor-glance">
        <LeafHeading id="arbor-glance" title={t("glance")} tone="starsea" icon={TreeDeciduous} variant="article" />
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {stats.map((stat) => (
            <div key={stat.label} className="panel flex flex-col-reverse gap-0.5 text-center">
              <dt className="text-fine text-muted">{stat.label}</dt>
              <dd className="font-display text-headline font-extrabold text-ink tabular-nums">{stat.value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section aria-labelledby="arbor-kinds">
        <LeafHeading id="arbor-kinds" title={t("byKind")} tone="starsea" icon={Sprout} variant="article" />
        <p className="mb-3 max-w-[68ch] text-small text-muted">{t("byKindNote")}</p>
        <ul className="grid gap-2 sm:grid-cols-2">
          {glance.groups.map((group) => (
            <li key={group.key} className="panel">
              <p className="font-extrabold text-ink">{groupTitle(group, kinds)}</p>
              <ul className="mt-1.5 flex flex-wrap gap-1.5">
                {group.steps.map((step) => (
                  <li
                    key={step.level}
                    className="inline-flex min-h-7 max-w-full items-baseline gap-1 rounded-2xl border-2 border-line bg-chip px-2.5 py-0.5 text-fine"
                  >
                    <span className="shrink-0 font-extrabold whitespace-nowrap tabular-nums">
                      {t("levelShort", { level: step.level })}
                    </span>
                    {step.names.length > 0 && <span className="min-w-0">· {step.names.join(" / ")}</span>}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
