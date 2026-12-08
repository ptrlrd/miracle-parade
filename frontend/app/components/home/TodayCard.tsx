"use client";

import { useId, useMemo } from "react";
import { useTranslations } from "next-intl";
import { IconTile } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { entityHref } from "@/lib/entity-links";
import { ConditionControls, usePlanetConditions } from "./conditions";
import { outNow, type TodayEntry } from "./today";

const ROW = 5;

export interface TodayProps {
  entries: TodayEntry[];
}

export default function TodayCard({ entries }: TodayProps) {
  const hs = useTranslations("home");
  const uid = useId();
  const state = usePlanetConditions();
  const { conditions } = state;
  const out = useMemo(() => (conditions ? outNow(entries, conditions) : []), [entries, conditions]);
  const ready = conditions !== null;
  const collapsible = out.length > ROW;
  const shown = collapsible ? out.slice(0, ROW - 1) : out;
  const more = out.length - shown.length;

  return (
    <aside
      aria-labelledby={`${uid}-title`}
      className="on-sheet min-w-0 rounded-[1.5rem] border-4 border-sheet-border bg-sheet p-3.5 shadow-[0_8px_0_var(--edge)] sm:rounded-[1.75rem] sm:border-[5px] sm:p-[1.125rem]"
    >
      <h2 id={`${uid}-title`} className="text-headline leading-tight">
        {hs("todayTitle")}
      </h2>
      <p className="mt-1 text-fine text-muted">{hs("todayLead")}</p>

      <ConditionControls state={state} />

      <div aria-live="polite" aria-busy={!ready} className="mt-1 min-h-[5.5rem]">
        {!ready ? (
          <p className="text-fine text-muted">{hs("loading")}</p>
        ) : out.length === 0 ? (
          <p className="text-small">{hs("noneAvailable")}</p>
        ) : (
          <>
            <p className="sr-only">{hs("outCount", { count: out.length })}</p>
            <ul className="grid grid-cols-5 gap-1.5 sm:gap-2">
              {shown.map(({ entry, places }) => (
                <li key={entry.art.id} className="min-w-0">
                  <Link
                    href={entityHref(entry)}
                    title={places.join(", ")}
                    className="group/out block rounded-ctl text-center text-micro leading-[1.15] text-ink"
                  >
                    <IconTile entity={entry.art} size="fill" className="mb-1" />
                    <span className="line-clamp-2 break-words group-hover/out:underline">
                      {entry.name}
                    </span>
                  </Link>
                </li>
              ))}
              {collapsible && (
                <li className="min-w-0">
                  <Link
                    href="/tools/catch-now"
                    className="block w-full rounded-ctl text-center text-micro leading-[1.15] text-ink"
                  >
                    <span className="mb-1 flex aspect-square w-full items-center justify-center rounded-ctl border-[3px] border-action-press/40 bg-action font-display text-subhead font-extrabold text-action-ink tabular-nums">
                      +{more}
                    </span>
                    {hs("seeAll")}
                  </Link>
                </li>
              )}
            </ul>
          </>
        )}
      </div>
    </aside>
  );
}
