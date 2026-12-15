"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface SegmentOption<T extends string> {
  value: T;
  label: ReactNode;
  id?: string;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  panelId,
  className,
}: {
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  panelId?: string;
  className?: string;
}) {
  const tabs = panelId !== undefined;
  return (
    <div
      role={tabs ? "tablist" : "group"}
      aria-label={label}
      className={cn(
        "grid auto-cols-fr grid-flow-col gap-1 overflow-x-auto rounded-full border-2 border-line bg-panel p-1 [scrollbar-width:none]",
        className,
      )}
    >
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            id={option.id}
            role={tabs ? "tab" : undefined}
            aria-selected={tabs ? on : undefined}
            aria-controls={tabs ? panelId : undefined}
            aria-pressed={tabs ? undefined : on}
            onClick={() => onChange(option.value)}
            className={cn(
              "inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-full px-2.5 text-center font-display text-small leading-tight font-extrabold break-keep transition-colors duration-150 sm:px-4",
              on ? "bg-action text-action-ink" : "text-ink hover:bg-panel-edge",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
