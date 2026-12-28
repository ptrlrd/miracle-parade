import type { ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Clock } from "lucide-react";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { IconTile, Tag } from "@/app/components/ui";
import { Hyphenated } from "@/app/components/ui/Hyphenated";
import { cn } from "@/lib/cn";
import { entityHref } from "@/lib/entity-links";
import type { CreatureRow } from "@/lib/islet-creatures";
import { localize } from "@/lib/localize";
import { artSource } from "@/lib/placeholder-art";
import type { Critter, Entity } from "@/types/game-data";
import { CutoffList } from "./CutoffList";
import { DoughAmount } from "./DoughAmount";
import { HoverCard } from "./HoverCard";
import { hourRange, PreviewBody } from "./sections";

export interface FactRow {
  entity: Entity;
  facts?: ReactNode;
  end?: ReactNode;
  current?: ReactNode;
}

const ROW = "flex h-full min-h-14 items-center gap-3 rounded-ctl py-2 text-ink";

export const ROW_CUTOFF = 8;

export const FACT_GRID = "grid lg:grid-cols-2 lg:gap-x-8";
export const FACT_ITEM = "min-w-0 border-b border-line";

const STACKED = "@max-md:flex-col @max-md:items-stretch @max-md:gap-y-0.5";

export function FactRowLink({ entity, facts, end, current, wideEnds = false }: FactRow & { wideEnds?: boolean }) {
  const locale = useLocale() as Locale;
  const content = (
    <>
      <IconTile entity={artSource(entity)} size="sm" className="size-10" />
      <span className={cn("flex min-w-0 flex-1 items-center gap-3", wideEnds && STACKED)}>
        <span className="min-w-0 flex-auto">
          <span className="block font-bold leading-snug hyphens-auto [overflow-wrap:break-word]">
            <Hyphenated>{localize(entity.name, locale)}</Hyphenated>
          </span>
          {facts && <span className="mt-0.5 block text-micro text-muted">{facts}</span>}
        </span>
        {(current || end) && (
          <span className="flex max-w-full flex-none items-center gap-2 font-extrabold empty:hidden">
            {current && <Tag>{current}</Tag>}
            {end}
          </span>
        )}
      </span>
    </>
  );
  if (current) {
    return (
      <div aria-current="true" className={ROW}>
        {content}
      </div>
    );
  }
  return (
    <HoverCard card={<PreviewBody entity={entity} />}>
      <Link href={entityHref(entity)} className={cn(ROW, "no-underline hover:bg-ground-deep")}>
        {content}
      </Link>
    </HoverCard>
  );
}

export function FactRows({
  rows,
  cutoff = ROW_CUTOFF,
  compared = false,
  wideEnds = false,
}: {
  rows: readonly FactRow[];
  cutoff?: number;
  compared?: boolean;
  wideEnds?: boolean;
}) {
  const t = useTranslations("cookList");
  return (
    <CutoffList
      cutoff={cutoff}
      showAll={t("showAll", { count: rows.length })}
      className={cn(compared ? "grid max-w-[44rem]" : FACT_GRID, wideEnds && "@container")}
      itemClassName={FACT_ITEM}
      items={rows.map((row) => ({ key: row.entity.id, node: <FactRowLink {...row} wideEnds={wideEnds} /> }))}
    />
  );
}

function CreatureFacts({ row, habitat }: { row: CreatureRow; habitat?: string }) {
  const t = useTranslations();
  const limited = row.hours.length > 0;
  const rest = [
    row.seasons.map((season) => t(`season.${season}`)).join(", "),
    row.weather.map((kind) => t(`weather.${kind}`)).join(", "),
  ].filter(Boolean);
  return (
    <>
      {habitat && `${habitat} · `}
      {limited && <Clock aria-hidden className="mr-1 inline size-3.5 align-[-0.15em]" strokeWidth={2} />}
      <span className="tabular-nums">{limited ? row.hours.map(hourRange).join(", ") : t("common.allDay")}</span>
      {rest.map((fact) => ` · ${fact}`).join("")}
    </>
  );
}

export function CreatureRows({
  rows,
  habitat,
}: {
  rows: readonly CreatureRow[];
  habitat?: (creature: Critter) => string;
}) {
  return (
    <FactRows
      rows={rows.map((row) => ({
        entity: row.creature,
        facts: <CreatureFacts row={row} habitat={habitat?.(row.creature)} />,
        end: row.price === null ? null : <DoughAmount amount={row.price} />,
      }))}
    />
  );
}
