import { useTranslations } from "next-intl";
import { IconTile } from "@/app/components/ui";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { Link } from "@/i18n/navigation";
import type { Voice } from "@/i18n/voices";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { artSource } from "@/lib/placeholder-art";
import type { MakeRow } from "@/lib/what-to-make";
import { CutoffList } from "./CutoffList";
import { EntityLink } from "./sections";

const MAKE_CUTOFF = 4;

export function WhatToMake({ rows, voice }: { rows: readonly MakeRow[]; voice: Voice }) {
  const t = useTranslations();
  const format = useSiteFormatter();
  return (
    <CutoffList
      cutoff={MAKE_CUTOFF}
      showAll={t("cookList.showAll", { count: rows.length })}
      className="grid max-w-[44rem]"
      itemClassName="border-b border-line py-2.5 last:border-b-0"
      items={rows.map(({ source, material, pieces, total }) => ({
        key: `${source?.id}-${material.id}`,
        node: (
          <div className="flex min-h-9 items-start gap-3">
            <IconTile entity={artSource(material)} size="sm" className="size-10" />
            <div className="min-w-0 flex-1">
              <p className="font-bold">
                {source
                  ? voice.t.rich("detail.makeGives", {
                      source: localize(source.name, voice.locale),
                      material: () => <EntityLink entity={material} spoken={voice.locale} />,
                    })
                  : <EntityLink entity={material} />}
              </p>
              <ul className="mt-0.5 flex flex-wrap items-center gap-x-4 text-small">
                {pieces.map(({ piece, amount }) => (
                  <li key={piece.id} className="inline-flex min-h-11 items-center gap-1 sm:min-h-8">
                    <EntityLink entity={piece} />
                    <span className="text-muted tabular-nums">×{format.number(amount)}</span>
                  </li>
                ))}
                {total > pieces.length && (
                  <li className="inline-flex min-h-11 items-center sm:min-h-8">
                    <Link href={`${entityHref(material)}#rel-usedIn`} className="link tap font-extrabold">
                      {t("dish.seeAll", { count: total })}
                    </Link>
                  </li>
                )}
              </ul>
            </div>
          </div>
        ),
      }))}
    />
  );
}
