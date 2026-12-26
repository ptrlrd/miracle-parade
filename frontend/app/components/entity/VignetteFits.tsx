import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { FittingVignette } from "@/lib/vignette-fit";
import { CutoffList } from "./CutoffList";

const VIGNETTES_SHOWN = 3;

export function VignetteFits({ vignettes }: { vignettes: readonly FittingVignette[] }) {
  const t = useTranslations();
  return (
    <CutoffList
      cutoff={VIGNETTES_SHOWN}
      showAll={t("cookList.showAll", { count: vignettes.length })}
      className="grid grid-cols-2 gap-3 sm:grid-cols-3"
      itemClassName="min-w-0"
      items={vignettes.map((vignette) => ({
        key: vignette.id,
        node: (
          <Link
            href={`/vignettes#${vignette.id}`}
            className="tile tile-lift flex h-full flex-col overflow-hidden rounded-panel! p-2 text-ink no-underline"
          >
            {vignette.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={vignette.image}
                alt=""
                loading="lazy"
                decoding="async"
                className="aspect-[4/3] w-full rounded-ctl object-cover"
              />
            )}
            <span className="mt-2 block font-bold leading-snug [overflow-wrap:anywhere]">{vignette.name}</span>
            {vignette.stars > 0 && (
              <span role="img" aria-label={t("profit.stars", { count: vignette.stars })} className="text-small text-muted">
                {"★".repeat(vignette.stars)}
              </span>
            )}
            <span className="mt-0.5 block text-micro font-semibold text-muted">
              {vignette.countsAs ? t("detail.countsAsNeed", { need: vignette.countsAs }) : t("detail.neededByName")}
            </span>
          </Link>
        ),
      }))}
    />
  );
}
