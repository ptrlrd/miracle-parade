"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { PhotoBackdrop } from "@/app/components/tools/PhotoBackdrop";
import { cn } from "@/lib/cn";
import { PHOTO_BACKGROUNDS, type PhotoBackgroundId } from "@/lib/passport-backgrounds";

const COMPACT = {
  track:
    "max-[359px]:flex max-[359px]:overflow-x-auto max-[359px]:overscroll-x-contain max-md:[@media(height<600px)]:flex max-md:[@media(height<600px)]:overflow-x-auto max-md:[@media(height<600px)]:overscroll-x-contain",
  item: "max-[359px]:w-14 max-[359px]:shrink-0 max-md:[@media(height<600px)]:w-14 max-md:[@media(height<600px)]:shrink-0",
};

function Track({ selected, children }: { selected: PhotoBackgroundId; children: ReactNode }) {
  const track = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = track.current;
    const chosen = box?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (!box || !chosen || box.scrollWidth <= box.clientWidth) return;
    box.scrollLeft = chosen.offsetLeft - (box.clientWidth - chosen.offsetWidth) / 2;
  }, [selected]);
  return (
    <div ref={track} className={cn("grid grid-cols-[repeat(4,minmax(0,1fr))] items-stretch gap-x-1 gap-y-1", COMPACT.track)}>
      {children}
    </div>
  );
}

export function PhotoBackgroundPicker({
  value,
  onChange,
}: {
  value: PhotoBackgroundId;
  onChange: (id: PhotoBackgroundId) => void;
}) {
  const t = useTranslations("marketBoard.card.booth");
  return (
    <div role="group" aria-label={t("backgrounds")} className="flex flex-col gap-1">
      <p aria-hidden className="text-fine font-bold text-muted">
        {t("backgrounds")}
      </p>
      <Track selected={value}>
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
              className={cn("flex min-h-11 min-w-11 cursor-pointer flex-col items-center justify-start gap-0.5 rounded-tile p-0.5 text-ink outline-offset-2 focus-visible:outline-[3px] focus-visible:outline-focus", COMPACT.item)}
            >
              <PhotoBackdrop
                id={entry.id}
                width={110}
                className={cn(
                  "h-11 w-8 rounded-md border-2 md:h-[3.75rem] md:w-11",
                  active ? "border-action ring-2 ring-action" : "border-line",
                )}
              />
              <span className={cn("line-clamp-2 w-full min-w-0 text-center text-micro leading-tight text-balance break-words hyphens-auto md:text-fine", active ? "font-extrabold" : "font-bold text-muted")}>
                {name}
              </span>
            </button>
          );
        })}
      </Track>
    </div>
  );
}
