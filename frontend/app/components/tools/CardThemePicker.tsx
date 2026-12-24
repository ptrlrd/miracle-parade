"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { CARD_THEMES, cardThemeSwatch, type CardThemeId } from "@/lib/share-card/card-themes";

export function CardThemePicker({
  shown,
  onChange,
}: {
  shown: CardThemeId;
  onChange: (theme: CardThemeId) => void;
}) {
  const t = useTranslations("marketBoard.card.theme");
  return (
    <div role="group" aria-label={t("legend")} className="flex flex-col gap-1">
      <p aria-hidden className="text-fine font-bold text-muted">
        {t("legend")}
      </p>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] items-stretch gap-1">
        {CARD_THEMES.map((id) => {
          const active = id === shown;
          const name = t(`names.${id}`);
          return (
            <button
              key={id}
              type="button"
              aria-pressed={active}
              title={name}
              onClick={() => onChange(id)}
              className="flex min-h-11 min-w-0 cursor-pointer flex-col items-center justify-start gap-0.5 rounded-tile p-0.5 text-ink outline-offset-2 focus-visible:outline-[3px] focus-visible:outline-focus"
            >
              <span
                aria-hidden
                style={{ background: cardThemeSwatch(id) }}
                className={cn("h-11 w-full rounded-md border-2", active ? "border-pick ring-2 ring-pick" : "border-line")}
              />
              <span
                className={cn(
                  "line-clamp-2 w-full min-w-0 text-center text-[0.6875rem] leading-tight text-balance hyphens-auto",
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
