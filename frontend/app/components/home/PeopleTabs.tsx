"use client";

import { useId, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface PeopleTab {
  key: string;
  label: string;
  count: number;
  more: ReactNode;
  panel: ReactNode;
}

export function PeopleTabs({ tabs, label }: { tabs: PeopleTab[]; label: string }) {
  const [current, setCurrent] = useState(tabs[0]?.key);
  const base = useId();
  const shown = tabs.find((tab) => tab.key === current) ?? tabs[0];
  if (!shown) return null;
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div
          role="tablist"
          aria-label={label}
          className="inline-flex gap-1 rounded-ctl bg-raise p-1"
        >
          {tabs.map((tab) => {
            const active = tab.key === shown.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                id={`${base}-${tab.key}-tab`}
                aria-selected={active}
                aria-controls={`${base}-${tab.key}-panel`}
                onClick={() => setCurrent(tab.key)}
                className={cn(
                  "min-h-11 rounded-[6px] px-4 text-small font-bold transition-colors duration-150",
                  active ? "bg-pick text-pick-ink" : "text-muted hover:bg-night-3",
                )}
              >
                {tab.label}
                <span className="ml-1.5 tabular-nums">{tab.count}</span>
              </button>
            );
          })}
        </div>
        <span className="text-small">{shown.more}</span>
      </div>
      <div
        role="tabpanel"
        id={`${base}-${shown.key}-panel`}
        aria-labelledby={`${base}-${shown.key}-tab`}
      >
        {shown.panel}
      </div>
    </>
  );
}
