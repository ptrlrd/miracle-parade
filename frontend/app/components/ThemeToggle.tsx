"use client";

import { useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { iconButtonClasses } from "@/app/components/ui/Button";
import { cn } from "@/lib/cn";
import { applyLook, DEFAULT_LOOK, otherLook, readLook, subscribeLook } from "@/lib/theme";

export default function ThemeToggle({ className }: { className?: string }) {
  const t = useTranslations("theme");
  const look = useSyncExternalStore(subscribeLook, readLook, () => DEFAULT_LOOK);
  const next = otherLook(look);
  const label = t("switchTo", { theme: t(next) });
  return (
    <button
      type="button"
      onClick={() => applyLook(next)}
      aria-label={label}
      title={label}
      className={cn(iconButtonClasses(), className)}
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden
        className="size-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {look === "dark" ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </>
        ) : (
          <path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a7 7 0 1 0 10.500 10.500Z" />
        )}
      </svg>
    </button>
  );
}
