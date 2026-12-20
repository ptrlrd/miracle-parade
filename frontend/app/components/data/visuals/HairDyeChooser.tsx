"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { DyeBadge, DyeDot } from "./DyeMark";

export interface DyeChoice {
  key: string;
  label: string;
  icon: string | null;
}

export interface DyePairing {
  other: DyeChoice;
  result: { key: string; label: string } | null;
}

export function HairDyeChooser({
  choices,
  pairings,
  className,
}: {
  choices: DyeChoice[];
  pairings: Record<string, DyePairing[]>;
  className?: string;
}) {
  const t = useTranslations("hairDye");
  const [picked, setPicked] = useState(choices[0]?.key ?? "");
  const color = choices.find((choice) => choice.key === picked);
  const rows = pairings[picked] ?? [];

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <p className="font-display text-fine font-extrabold">{t("pickColor")}</p>
      <div className="flex flex-wrap gap-2">
        {choices.map((choice) => (
          <button
            key={choice.key}
            type="button"
            aria-pressed={choice.key === picked}
            onClick={() => setPicked(choice.key)}
            className="inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-line bg-chip py-1 ps-1 pe-3 text-fine font-extrabold hover:border-line-strong aria-pressed:border-line-strong aria-pressed:bg-panel"
          >
            <DyeBadge dye={choice.key} icon={choice.icon} className="size-9" />
            {choice.label}
          </button>
        ))}
      </div>
      {color && (
        <div className="flex flex-col gap-2 rounded-ctl border-2 border-line bg-paper p-3">
          <p className="text-fine font-extrabold">{t("pairWith", { color: color.label })}</p>
          <ul className="flex flex-col divide-y-2 divide-dashed divide-line">
            {rows.map((row) => (
              <li key={row.other.key} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-2 text-small">
                <span className="sr-only">
                  {t("pairSentence", {
                    color: color.label,
                    other: row.other.label,
                    result: row.result?.label ?? t("none"),
                  })}
                </span>
                <span aria-hidden className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-muted">+</span>
                  <span className="flex items-center gap-1.5">
                    <DyeDot dye={row.other.key} className="size-4" />
                    {row.other.label}
                  </span>
                  <span className="text-muted">=</span>
                  {row.result ? (
                    <span className="flex items-center gap-1.5 font-extrabold">
                      <DyeDot dye={row.result.key} className="size-4" />
                      {row.result.label}
                    </span>
                  ) : (
                    <span className="text-muted">{t("none")}</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
