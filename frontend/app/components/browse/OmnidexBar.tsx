"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import { chipClasses, useScrollEdges } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import type { BrowseBar, BrowseConfig } from "./types";

export interface OmnidexBarProps {
  config: BrowseConfig;
  bar: BrowseBar;
  category: string | null;
  tabs: string[];
  counts: Record<string, Record<string, number>>;
  onCategory: (category: string | null) => void;
  onTab: (tab: string) => void;
}

function Rail({ label, selected, children }: { label: string; selected: string; children: ReactNode }) {
  const rail = useRef<HTMLDivElement>(null);
  const edges = useScrollEdges(rail);
  useEffect(() => {
    const node = rail.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    const box = rail.current;
    if (!node || !box) return;
    box.scrollTo({ left: Math.max(0, node.offsetLeft - (box.clientWidth - node.offsetWidth) / 2) });
  }, [selected]);
  return (
    <div
      ref={rail}
      {...edges}
      role="group"
      aria-label={label}
      className="scroll-fade relative flex min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {children}
    </div>
  );
}

function Pill({
  pressed,
  count,
  onClick,
  children,
}: {
  pressed: boolean;
  count?: number;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(chipClasses({ pressed, touch: true }), "shrink-0")}
    >
      {children}
      {count !== undefined && (
        <span className={cn("text-micro font-bold tabular-nums", !pressed && "text-muted")}>{count}</span>
      )}
    </button>
  );
}

export function OmnidexBar({
  config,
  bar,
  category,
  tabs,
  counts,
  onCategory,
  onTab,
}: OmnidexBarProps) {
  const bs = useTranslations("browse");
  const categoryCounts = counts[bar.categoryFacet] ?? {};
  const tabCounts = counts[bar.tabFacet] ?? {};
  const total = Object.values(categoryCounts).reduce((sum, value) => sum + value, 0);
  const open = bar.categories.find((each) => each.value === category);
  const tabLabels = new Map(
    (config.facets.find((facet) => facet.key === bar.tabFacet)?.options ?? []).map((o) => [o.value, o.label]),
  );
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="flex min-w-0 flex-col gap-1.5">
        <Rail label={bs("categoryLabel")} selected={category ?? ""}>
          <Pill pressed={category === null && tabs.length === 0} count={total} onClick={() => onCategory(null)}>
            {bs("allTab")}
          </Pill>
          {bar.categories.map((each) => (
            <Pill
              key={each.value}
              pressed={category === each.value}
              count={categoryCounts[each.value] ?? 0}
              onClick={() => onCategory(each.value)}
            >
              {each.label}
            </Pill>
          ))}
          {bar.links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="link inline-flex min-h-11 shrink-0 items-center gap-0.5 px-2 text-small font-bold whitespace-nowrap"
            >
              {link.label}
              <ChevronRight aria-hidden className="size-4" strokeWidth={2.6} />
            </Link>
          ))}
        </Rail>
        {open && open.tabs.length > 1 && (
          <Rail label={bs("tabLabel")} selected={tabs.join(",")}>
            <Pill
              pressed={tabs.length === 0}
              count={open.tabs.reduce((sum, each) => sum + (tabCounts[each] ?? 0), 0)}
              onClick={() => onCategory(open.value)}
            >
              {bs("allTab")}
            </Pill>
            {open.tabs.map((each) => (
              <Pill key={each} pressed={tabs.includes(each)} count={tabCounts[each] ?? 0} onClick={() => onTab(each)}>
                {tabLabels.get(each) ?? each}
              </Pill>
            ))}
          </Rail>
        )}
      </div>
    </div>
  );
}
