"use client";

import { useId, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ScrollFade } from "./ScrollFade";
import { COLLAPSE_OVER_ROWS } from "@/lib/table-labels";

export function TableFrame({
  rows,
  stack,
  collapse = true,
  compact = false,
  children,
}: {
  rows: number;
  stack: boolean;
  collapse?: boolean;
  compact?: boolean;
  children: ReactNode;
}) {
  const t = useTranslations("common");
  const [open, setOpen] = useState(false);
  const id = useId();
  const long = collapse && stack && rows > COLLAPSE_OVER_ROWS;
  return (
    <div className="wiki-table-frame rounded-ctl" data-collapsed={long && !open ? "" : undefined}>
      <ScrollFade className="overflow-x-auto rounded-ctl">
        <table id={id} className="wiki-table" data-stack={stack ? "" : undefined} data-compact={compact ? "" : undefined}>
          {children}
        </table>
      </ScrollFade>
      {long && (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
          className="wiki-table-toggle"
        >
          {open ? t("showFewerRows") : t("showAllRows", { count: rows })}
        </button>
      )}
    </div>
  );
}
