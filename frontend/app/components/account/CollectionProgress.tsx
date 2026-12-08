"use client";

import { useId, useMemo } from "react";
import { useTranslations } from "next-intl";
import { useFoundMap } from "@/app/components/found/found-store";
import { DATABASE_NAV } from "@/app/components/shell/nav";
import { SectionMark } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import type { SectionCounts } from "@/lib/api";
import { SEGMENT_KINDS, type RouteSegment } from "@/lib/entity-links";

const UNTRACKED: readonly RouteSegment[] = ["starsea", "currencies"];
const MIN_SHARE = 0.02;
const SECTIONS = DATABASE_NAV.filter((section) => !UNTRACKED.includes(section.key));

export function Bar({ found, total, label }: { found: number; total: number; label: string }) {
  const share = total > 0 && found > 0 ? Math.max(MIN_SHARE, Math.min(1, found / total)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={Math.min(found, total)}
      className="h-2.5 w-full overflow-hidden rounded-full bg-panel-edge"
    >
      <div
        className="h-full rounded-full bg-action transition-[width] duration-300"
        style={{ width: `${share * 100}%` }}
      />
    </div>
  );
}

export function percent(found: number, total: number): number {
  if (total <= 0 || found <= 0) return 0;
  return Math.min(100, Math.max(1, Math.floor((found / total) * 100)));
}

export function CollectionProgress({ totals }: { totals: SectionCounts }) {
  const t = useTranslations();
  const uid = useId();
  const found = useFoundMap();
  const rows = useMemo(() => {
    const kinds = Object.values(found);
    return SECTIONS.map((section) => {
      const total = totals[section.key] ?? 0;
      const marked = kinds.reduce(
        (sum, kind) => sum + (SEGMENT_KINDS[section.key].includes(kind) ? 1 : 0),
        0,
      );
      return { ...section, total, found: total > 0 ? Math.min(marked, total) : marked };
    });
  }, [found, totals]);
  const overall = rows.reduce(
    (sum, row) => ({ found: sum.found + row.found, total: sum.total + row.total }),
    { found: 0, total: 0 },
  );

  return (
    <section aria-labelledby={`${uid}-title`} className="flex w-full max-w-[68ch] flex-col gap-3">
      <div>
        <h2 id={`${uid}-title`}>{t("account.progressTitle")}</h2>
        <p className="mt-1 text-small text-muted">{t("account.progressLead")}</p>
      </div>

      <div className="panel">
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-display text-lead font-extrabold">{t("account.progressOverall")}</p>
          <p className="font-display text-headline font-extrabold tabular-nums">
            {overall.total > 0
              ? t("account.progressCount", { found: overall.found, total: overall.total })
              : t("account.progressFound", { found: overall.found })}
          </p>
        </div>
        {overall.total > 0 && (
          <div className="mt-2 flex items-center gap-3">
            <Bar
              found={overall.found}
              total={overall.total}
              label={t("account.progressOverall")}
            />
            <span className="w-11 flex-none text-right text-small font-extrabold tabular-nums">
              {t("account.progressPercent", { percent: percent(overall.found, overall.total) })}
            </span>
          </div>
        )}
      </div>

      <ul className="flex flex-col">
        {rows.map((row) => (
          <li
            key={row.key}
            className="flex flex-col gap-1.5 border-b-2 border-dashed border-line py-2.5 last:border-b-0"
          >
            <div className="flex items-center gap-2.5">
              <SectionMark tone={row.key} className="size-7" />
              <Link href={row.href} className="link min-w-0 font-display text-lead font-extrabold">
                {t(`nav.${row.key}`)}
              </Link>
              <span className="ml-auto flex-none text-small font-bold tabular-nums">
                {row.total > 0
                  ? t("account.progressCount", { found: row.found, total: row.total })
                  : t("account.progressFound", { found: row.found })}
              </span>
            </div>
            {row.total > 0 && (
              <div className="flex items-center gap-3">
                <Bar found={row.found} total={row.total} label={t(`nav.${row.key}`)} />
                <span className="w-11 flex-none text-right text-fine font-bold text-muted tabular-nums">
                  {t("account.progressPercent", { percent: percent(row.found, row.total) })}
                </span>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
