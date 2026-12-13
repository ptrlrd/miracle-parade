"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { BROWSE_PHONE_ROWS } from "./home-styles";

export function BrowseGrid({ total, children }: { total: number; children: ReactNode }) {
  const t = useTranslations("home");
  const [open, setOpen] = useState(false);
  return (
    <>
      <ul
        id="home-browse-list"
        data-open={open}
        className="group/browse grid grid-cols-4 gap-x-3 gap-y-[1.1rem] sm:grid-cols-6 sm:gap-y-6 lg:grid-cols-8"
      >
        {children}
      </ul>
      {total > BROWSE_PHONE_ROWS && (
        <button
          type="button"
          aria-expanded={open}
          aria-controls="home-browse-list"
          onClick={() => setOpen((was) => !was)}
          className="mx-auto mt-4 flex min-h-11 items-center gap-1.5 rounded-full border-2 border-rule-strong px-5 font-display text-small font-extrabold whitespace-nowrap text-ink transition-colors duration-150 hover:bg-raise sm:hidden"
        >
          {open ? t("showFewer") : t("showAll", { count: total })}
          <ChevronDown
            aria-hidden
            className={cn("size-4 transition-transform duration-150", open && "rotate-180")}
            strokeWidth={2.4}
          />
        </button>
      )}
    </>
  );
}
