"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { IconTile, Segmented, chipClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import type { ArtSource } from "@/lib/placeholder-art";
import { SEASONS, type Season } from "@/types/game-data";

const FIRST = 12;

export interface SeasonalCreature {
  id: string;
  name: string;
  href: string;
  art: ArtSource;
}

export function SeasonalCreatures({
  bySeason,
  current,
}: {
  bySeason: Record<Season, SeasonalCreature[]>;
  current: Season;
}) {
  const t = useTranslations();
  const [season, setSeason] = useState<Season>(current);
  const [all, setAll] = useState(false);
  const rows = bySeason[season];
  const shown = all ? rows : rows.slice(0, FIRST);

  return (
    <div className="flex flex-col gap-3">
      <Segmented
        legend={t("calendar.season")}
        value={season}
        onChange={(next) => {
          setSeason(next);
          setAll(false);
        }}
        options={SEASONS.map((each) => ({
          value: each,
          label: (
            <>
              {t(`season.${each}`)}
              <span className="ml-1 font-bold opacity-80 tabular-nums">{bySeason[each].length}</span>
            </>
          ),
        }))}
        className="sm:w-fit [&>label]:px-1.5 sm:[&>label]:px-4"
      />
      <div aria-live="polite">
        {rows.length === 0 ? (
          <p className="text-small text-muted">{t("calendar.noneLimited")}</p>
        ) : (
          <ul className="grid gap-x-4 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-4">
            {shown.map((critter) => (
              <li key={critter.id} className="flex min-w-0 items-center gap-2">
                <IconTile entity={critter.art} size="sm" />
                <Link href={critter.href} className="link min-w-0 text-small font-bold break-words">
                  {critter.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      {rows.length > FIRST && (
        <button
          type="button"
          aria-expanded={all}
          onClick={() => setAll((open) => !open)}
          className={cn(chipClasses({ roomy: true }), "self-start")}
        >
          {all ? t("calendar.showFewer") : t("calendar.showAll", { count: rows.length })}
        </button>
      )}
    </div>
  );
}
