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
    { value: "list", label: bs("viewList"), icon: <ListIcon /> },
  ];
  return (
    <div
      role="group"
      aria-label={bs("viewLabel")}
      className="inline-flex shrink-0 gap-0.5 rounded-full bg-panel p-[3px] sm:order-last"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={view === option.value}
          aria-label={option.label}
          title={option.label}
          onClick={() => onChange(option.value)}
          className={cn(
            "inline-flex size-[2.375rem] cursor-pointer items-center justify-center rounded-full transition-colors duration-150 sm:size-[2.125rem]",
            view === option.value ? "bg-action text-action-ink" : "text-ink hover:bg-panel-edge",
          )}
        >
          {option.icon}
        </button>
      ))}
    </div>
  );
}
