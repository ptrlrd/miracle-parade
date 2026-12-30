"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { CHART_ANCHOR, chartAnchor, flowLayout } from "@/lib/flower-chart";
import { hashOf } from "@/lib/hash";
import { FlowerPicture } from "./FlowerPicture";
import type { FlowerSpeciesView, FlowerView } from "./FlowerBreeder";

const HEAD = "bg-panel p-3 text-start font-display text-fine font-extrabold sm:sticky sm:top-16 sm:z-edge";
const CELL = "block px-3 pb-3 align-top sm:table-cell sm:p-4";
const LABEL = "mb-2 block font-display text-fine font-extrabold sm:hidden";

function Name({ flower, className }: { flower: FlowerView; className?: string }) {
  return flower.href ? (
    <Link href={flower.href} className={cn("link min-w-0 break-words max-sm:inline-flex max-sm:min-h-11 max-sm:items-center", className)}>
      {flower.name}
    </Link>
  ) : (
    <span className={cn("min-w-0 break-words", className)}>{flower.name}</span>
  );
}

function Card({
  flower,
  parents,
  stepLabel,
}: {
  flower: FlowerView;
  parents: FlowerView[];
  stepLabel: string;
}) {
  return (
    <li className="flex flex-col gap-2 rounded-ctl border border-line-strong bg-paper p-3">
      <span className="flex flex-wrap items-center justify-between gap-2">
        {parents.length === 2 && (
          <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-fine font-bold text-muted">
            {parents.map((parent, at) => (
              <span key={`${parent.key}-${at}`} className="flex min-w-0 items-center gap-1.5">
                {at > 0 && <span aria-hidden className="font-extrabold">+</span>}
                <FlowerPicture icon={parent.icon} className="size-6" />
                <span className="min-w-0 break-words">{parent.short}</span>
              </span>
            ))}
          </span>
        )}
        {stepLabel && (
          <span className="rounded-ctl bg-raise px-2 py-0.5 text-micro text-sheet-ink sm:hidden">{stepLabel}</span>
        )}
      </span>
      <span className="flex items-center gap-3">
        <FlowerPicture icon={flower.icon} className="size-14" />
        <Name flower={flower} className="font-display text-lead leading-tight font-extrabold" />
      </span>
    </li>
  );
}

export function FlowerChart({ species }: { species: FlowerSpeciesView[] }) {
  const t = useTranslations("flowers");
  useEffect(() => {
    const id = hashOf(window.location.hash);
    if (id.startsWith(CHART_ANCHOR)) document.getElementById(id)?.scrollIntoView();
  }, []);
  const stepLabel = (number: number) => t("step", { number });
  const layouts = species.map((entry) => ({ entry, layout: flowLayout(entry.colors, entry.pairs) }));
  const steps = Math.max(0, ...layouts.map(({ layout }) => layout.steps.length));
  const numbers = Array.from({ length: steps }, (_, at) => at + 1);
  const unrouted = layouts.some(({ layout }) => layout.unrouted.length > 0);
  const crossColumns = numbers.length + (unrouted ? 1 : 0);

  return (
    <div className="flex flex-col gap-4">
      <nav aria-label={t("jumpLabel")}>
        <ul className="flex flex-wrap gap-1.5">
          {species.map((entry) => (
            <li key={entry.key}>
              <Link
                href={`#${chartAnchor(entry.key)}`}
                className="link rounded-ctl border border-line-strong bg-chip px-3 py-1 text-small font-extrabold max-sm:inline-flex max-sm:min-h-11 max-sm:items-center"
              >
                {entry.name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="rounded-ctl border border-line-strong bg-paper">
        <table className="block w-full border-collapse sm:table sm:table-fixed">
          <caption className="sr-only">{t("chartSummary")}</caption>
          <thead className="sr-only sm:not-sr-only sm:table-header-group">
            <tr className="sm:table-row">
              <th scope="col" className={cn(HEAD, "sm:w-52")}>
                {t("flowerColumn")}
              </th>
              <th scope="col" className={HEAD}>
                {t("fromSeed")}
              </th>
              {numbers.map((number) => (
                <th key={number} scope="col" className={HEAD}>
                  {stepLabel(number)}
                </th>
              ))}
              {unrouted && (
                <th scope="col" className={HEAD}>
                  {t("unroutedColumn")}
                </th>
              )}
            </tr>
          </thead>
          <tbody className="block sm:table-row-group">
            {layouts.map(({ entry, layout }) => {
              const byKey = new Map(entry.colors.map((color) => [color.key, color]));
              const icon = entry.colors.find((color) => color.seed)?.icon;
              return (
                <tr
                  key={entry.key}
                  id={chartAnchor(entry.key)}
                  className="block scroll-mt-24 border-t-2 border-line first:border-t-0 even:bg-panel/40 sm:table-row"
                >
                  <th scope="row" className="block p-3 text-start align-top sm:table-cell sm:p-4">
                    <span className="flex items-center gap-3">
                      <FlowerPicture icon={icon} className="size-12" />
                      <span className="font-display text-headline font-extrabold">{entry.name}</span>
                    </span>
                  </th>
                  <td className={CELL}>
                    <span className={LABEL}>{t("fromSeed")}</span>
                    <ul className="flex flex-wrap gap-2">
                      {layout.base.map(({ color, quiet }) => (
                        <li
                          key={color.key}
                          className={cn(
                            "flex min-h-11 items-center gap-2 rounded-ctl border-2 py-1 ps-1 pe-3",
                            quiet ? "border-line bg-panel text-muted" : "border-line bg-chip",
                          )}
                        >
                          <FlowerPicture icon={color.icon} className="size-9" />
                          <Name flower={color} className="text-small font-extrabold" />
                        </li>
                      ))}
                    </ul>
                  </td>
                  {entry.pairs.length === 0 ? (
                    <td colSpan={crossColumns} className={CELL}>
                      <p className="rounded-ctl bg-note px-3.5 py-2.5 text-small font-bold">{t("noCrosses")}</p>
                    </td>
                  ) : (
                    <>
                      {numbers.map((number) => {
                        const column = layout.steps.find((candidate) => candidate.step === number);
                        return (
                          <td
                            key={number}
                            className={cn("px-3 pb-3 align-top sm:p-4", column ? "block sm:table-cell" : "hidden sm:table-cell")}
                          >
                            {column && (
                              <>
                                <span className={LABEL}>{stepLabel(number)}</span>
                                <ul className="flex flex-col gap-2.5">
                                  {column.cards.map(({ color, pair }) => (
                                    <Card
                                      key={color.key}
                                      flower={color}
                                      parents={
                                        pair
                                          ? [byKey.get(pair.a), byKey.get(pair.b)].filter(
                                              (parent): parent is FlowerView => parent !== undefined,
                                            )
                                          : []
                                      }
                                      stepLabel={stepLabel(number)}
                                    />
                                  ))}
                                </ul>
                              </>
                            )}
                          </td>
                        );
                      })}
                      {unrouted && (
                        <td className={CELL}>
                          <ul className="flex flex-col gap-2.5">
                            {layout.unrouted.map((color) => (
                              <Card key={color.key} flower={color} parents={[]} stepLabel="" />
                            ))}
                          </ul>
                        </td>
                      )}
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
