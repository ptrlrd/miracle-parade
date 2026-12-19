"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { CARD_THEMES, cardThemeSwatch, type CardThemeId } from "@/lib/share-card/card-themes";

export function CardThemePicker({
  value,
  pending,
  disabled,
  onChange,
}: {
  value: CardThemeId;
  pending: CardThemeId | null;
  disabled: boolean;
  onChange: (theme: CardThemeId) => void;
}) {
  const t = useTranslations("marketBoard.card.theme");
  const shown = pending ?? value;
  return (
    <div role="group" aria-label={t("legend")} className="flex flex-col gap-1">
      <p aria-hidden className="text-fine font-bold text-muted">
        {t("legend")}
      </p>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(4.25rem,1fr))] items-stretch gap-1">
        {CARD_THEMES.map((id) => {
          const active = id === shown;
          const name = t(`names.${id}`);
          return (
            <button
              key={id}
              type="button"
              aria-pressed={active}
              title={name}
              disabled={disabled}
              onClick={() => onChange(id)}
              className="flex min-h-11 min-w-11 cursor-pointer flex-col items-center justify-start gap-0.5 rounded-tile p-0.5 text-ink outline-offset-2 focus-visible:outline-[3px] focus-visible:outline-focus disabled:cursor-wait"
            >
              <span
                aria-hidden
                style={{ background: cardThemeSwatch(id) }}
                className={cn("h-11 w-full rounded-md border-2", active ? "border-action ring-2 ring-action" : "border-line")}
              />
              <span
                className={cn(
                  "line-clamp-2 w-full min-w-0 text-center text-fine leading-tight text-balance break-words",
                  active ? "font-extrabold" : "font-bold text-muted",
                )}
              >
                {name}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
