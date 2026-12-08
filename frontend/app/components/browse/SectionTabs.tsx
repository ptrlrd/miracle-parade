"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { sectionTabs, type RouteSegment } from "@/lib/entity-links";

const TAB =
  "rounded-t-ctl px-3.5 pt-[0.4375rem] pb-[0.5625rem] font-display text-base leading-tight font-extrabold whitespace-nowrap sm:px-[1.125rem]";

export function SectionTabs({ segment }: { segment: RouteSegment }) {
  const t = useTranslations();
  const tabs = sectionTabs(segment);
  if (!tabs) return null;
  return (
    <nav
      aria-label={t(`nav.${tabs[0]}`)}
      className="on-sheet relative z-[1] -mb-1 flex items-end gap-1.5 overflow-x-auto px-4 sm:-mb-[5px] sm:px-[1.625rem]"
    >
      {tabs.map((tab) => (
        <Link
          key={tab}
          href={`/${tab}`}
          aria-current={tab === segment ? "page" : undefined}
          className={cn(
            TAB,
            tab === segment
              ? "bg-sheet-border text-ink"
              : "bg-panel-edge text-ink hover:brightness-105",
          )}
        >
          {t(`browse.sectionTabs.${tab}`)}
        </Link>
      ))}
    </nav>
  );
}
