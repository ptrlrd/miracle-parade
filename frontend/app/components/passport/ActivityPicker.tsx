"use client";

import { useId } from "react";
import { useTranslations } from "next-intl";
import { CARD_ACTIVITIES, MAX_CARD_ACTIVITIES, activityPickerIcon, type CardActivityId } from "@/lib/share-card/activities";
import { cn } from "@/lib/cn";

export function nextActivities(picked: readonly string[], id: string): string[] {
  if (picked.includes(id)) return picked.filter((each) => each !== id);
  return picked.length >= MAX_CARD_ACTIVITIES ? [...picked] : [...picked, id];
}

export function ActivityPicker({
  value,
  onChange,
}: {
  value: readonly string[];
  onChange: (next: string[]) => void;
}) {
  const t = useTranslations("passportHobbies");
  const names = useTranslations("marketBoard.card.activities");
  const id = useId();
  const full = value.length >= MAX_CARD_ACTIVITIES;
  return (
    <div role="group" aria-labelledby={`${id}-title`} aria-describedby={`${id}-hint`} className="col-span-full flex min-w-0 flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <span id={`${id}-title`} className="text-small font-bold">
          {names("label")}
        </span>
        <span role="status" className="text-fine font-bold">
          {t(full ? "full" : "count", { count: value.length, max: MAX_CARD_ACTIVITIES })}
        </span>
      </div>
      <span id={`${id}-hint`} className="text-fine text-muted">
        {t("hint", { max: MAX_CARD_ACTIVITIES })}
      </span>
      <ul className="grid grid-cols-3 gap-2 min-[30rem]:grid-cols-4 lg:grid-cols-6">
        {CARD_ACTIVITIES.map((activity) => {
          const at = value.indexOf(activity.id);
          const picked = at >= 0;
          const icon = activityPickerIcon(activity);
          const name = names(activity.id as CardActivityId);
          const locked = full && !picked;
          return (
            <li key={activity.id} className="flex min-w-0">
              <button
                type="button"
                aria-pressed={picked}
                aria-disabled={locked}
                aria-label={picked ? t("pickedAs", { name, position: at + 1 }) : name}
                onClick={() => {
                  if (!locked) onChange(nextActivities(value, activity.id));
                }}
                className={cn(
                  "relative flex min-h-[5.5rem] w-full min-w-0 flex-col items-center justify-center gap-1 rounded-ctl border px-1 py-2 text-center text-[0.7rem] font-bold leading-tight transition-colors duration-150 min-[30rem]:text-fine",
                  picked
                    ? "border-pick bg-pick text-pick-ink"
                    : locked
                      ? "border-line bg-raise text-muted opacity-60"
                      : "border-line-strong bg-paper text-ink hover:border-muted",
                )}
              >
                {picked && (
                  <span
                    aria-hidden
                    className="absolute top-1 left-1 flex size-5 items-center justify-center rounded-ctl bg-pick-ink text-fine font-extrabold text-pick"
                  >
                    {at + 1}
                  </span>
                )}
                {icon ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={icon} alt="" width={36} height={36} decoding="async" className="size-9 object-contain" />
                ) : (
                  <span aria-hidden className="size-9" />
                )}
                <span data-tile-label className="w-full min-w-0 hyphens-auto">{name}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
