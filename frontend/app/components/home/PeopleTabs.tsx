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
          className="inline-flex rounded-full border-2 border-line bg-chip p-1"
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
                  "min-h-9 rounded-full px-4 font-display text-small font-extrabold transition-colors duration-150",
                  active ? "bg-action text-action-ink" : "text-ink hover:bg-raise",
                )}
              >
                {tab.label}
                <span className="ml-1.5 tabular-nums opacity-75">{tab.count}</span>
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
