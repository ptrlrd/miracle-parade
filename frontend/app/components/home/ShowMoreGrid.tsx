"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

export function ShowMoreGrid({
  id,
  total,
  shown,
  more,
  everywhere,
  className,
  children,
}: {
  id: string;
  total: number;
  shown: number;
  more: string;
  everywhere?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const t = useTranslations("home");
  const [open, setOpen] = useState(false);
  return (
    <>
      <ul id={id} data-open={open} className={cn("group/more", className)}>
        {children}
      </ul>
      {total > shown && (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((was) => !was)}
          className={cn(
            "mx-auto mt-4 flex min-h-11 items-center gap-1.5 rounded-full border-2 border-rule-strong px-5 font-display text-small font-extrabold whitespace-nowrap text-ink transition-colors duration-150 hover:bg-raise sm:mt-5",
            !everywhere && "sm:hidden",
          )}
        >
          {open ? t("showFewer") : more}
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
