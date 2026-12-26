import { useLocale, useTranslations } from "next-intl";
import { IconTile } from "@/app/components/ui";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { artSource } from "@/lib/placeholder-art";
import type { MakeRow } from "@/lib/what-to-make";
import { EntityLink } from "./sections";

export function WhatToMake({ rows }: { rows: readonly MakeRow[] }) {
  const locale = useLocale() as Locale;
  const t = useTranslations();
  const format = useSiteFormatter();
  return (
    <ul className="grid max-w-[44rem]">
      {rows.map(({ source, material, pieces, total }) => (
        <li
          key={`${source?.id}-${material.id}`}
          className="flex min-h-14 items-start gap-3 border-b border-line py-2.5 last:border-b-0"
        >
          <IconTile entity={artSource(material)} size="sm" className="size-10" />
          <div className="min-w-0 flex-1">
            <p className="font-bold">
              {source
                ? t.rich("detail.makeGives", {
                    source: localize(source.name, locale),
                    material: () => <EntityLink entity={material} />,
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
        </li>
      ))}
    </ul>
  );
}
