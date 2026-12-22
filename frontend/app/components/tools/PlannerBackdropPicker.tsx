"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { backdropClass, PLANNER_BACKDROPS, type PlannerBackdrop } from "@/lib/planner-backdrop";

export function PlannerBackdropPicker({
  value,
  onChange,
}: {
  value: PlannerBackdrop;
  onChange: (id: PlannerBackdrop) => void;
}) {
  const t = useTranslations("planner");
  return (
    <div role="group" aria-label={t("backdrop.label")} className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <p aria-hidden className="text-fine font-bold text-muted">
        {t("backdrop.label")}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {PLANNER_BACKDROPS.map((id) => {
          const active = id === value;
          const name = t(`backdrop.${id}`);
          return (
            <button
              key={id}
              type="button"
              aria-pressed={active}
              title={name}
              onClick={() => onChange(id)}
              className="flex min-h-11 min-w-11 cursor-pointer flex-col items-center gap-0.5 rounded-tile p-0.5 text-ink outline-offset-2 focus-visible:outline-[3px] focus-visible:outline-focus"
            >
              <span
                aria-hidden
                className={cn(
                  "h-7 w-11 rounded-md border-2",
                  backdropClass(id),
                  active ? "border-pick ring-2 ring-pick" : "border-line-strong",
                )}
              />
              <span className={cn("text-micro leading-tight", active ? "font-extrabold" : "font-bold text-muted")}>
                {name}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
