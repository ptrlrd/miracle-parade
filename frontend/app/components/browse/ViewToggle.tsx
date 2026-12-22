"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { GridIcon, LineIcon, ListIcon } from "./icons";
import type { BrowseViewMode } from "./types";

export function ViewToggle({
  view,
  line,
  onChange,
}: {
  view: BrowseViewMode;
  line: boolean;
  onChange: (view: BrowseViewMode) => void;
}) {
  const bs = useTranslations("browse");
  const options: { value: BrowseViewMode; label: string; icon: ReactNode }[] = [
    line
      ? { value: "grid", label: bs("viewLine"), icon: <LineIcon /> }
      : { value: "grid", label: bs("viewGrid"), icon: <GridIcon /> },
    { value: "list", label: bs("viewTable"), icon: <ListIcon /> },
  ];
  return (
    <div
      role="group"
      aria-label={bs("viewLabel")}
      className="inline-flex shrink-0 gap-0.5 rounded-ctl bg-raise p-[3px] sm:order-last"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={view === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            "inline-flex h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-[6px] px-3 text-small font-bold transition-colors duration-150",
            view === option.value ? "bg-pick text-pick-ink" : "text-muted hover:bg-peach",
          )}
        >
          {option.icon}
          <span>{option.label}</span>
        </button>
      ))}
    </div>
  );
}
