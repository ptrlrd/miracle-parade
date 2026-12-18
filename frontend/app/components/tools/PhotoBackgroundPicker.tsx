"use client";

import { useTranslations } from "next-intl";
import { PhotoBackdrop } from "@/app/components/tools/PhotoBackdrop";
import { cn } from "@/lib/cn";
import { PHOTO_BACKGROUNDS, type PhotoBackgroundId } from "@/lib/passport-backgrounds";

export function PhotoBackgroundPicker({
  value,
  onChange,
}: {
  value: PhotoBackgroundId;
  onChange: (id: PhotoBackgroundId) => void;
}) {
  const t = useTranslations("marketBoard.card.booth");
  return (
    <div role="group" aria-label={t("backgrounds")} className="flex flex-col gap-1.5">
      <p aria-hidden className="text-fine font-bold text-muted">
        {t("backgrounds")}
      </p>
      <div className="grid grid-cols-4 gap-x-1 gap-y-2">
        {PHOTO_BACKGROUNDS.map((entry) => {
          const active = entry.id === value;
          const name = t(`background.${entry.id}`);
          return (
            <button
              key={entry.id}
              type="button"
              aria-pressed={active}
              title={name}
              onClick={() => onChange(entry.id)}
              className="flex min-h-11 min-w-11 cursor-pointer flex-col items-center gap-1 rounded-tile p-0.5 text-ink outline-offset-2 focus-visible:outline-[3px] focus-visible:outline-focus"
            >
              <PhotoBackdrop
                id={entry.id}
                width={110}
                className={cn(
                  "h-[3.75rem] w-11 rounded-md border-2",
                  active ? "border-action ring-2 ring-action" : "border-line",
                )}
              />
              <span className={cn("max-w-full truncate text-fine leading-tight", active ? "font-extrabold" : "font-bold text-muted")}>
                {name}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
