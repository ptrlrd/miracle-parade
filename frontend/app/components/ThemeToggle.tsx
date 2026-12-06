"use client";

import { useEffect, useLayoutEffect, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { iconButtonClasses } from "@/app/components/ui/Button";
import { cn } from "@/lib/cn";
import {
  applyTheme,
  DEFAULT_THEME,
  readTheme,
  restoreTheme,
  subscribeTheme,
  syncThemeColor,
} from "@/lib/theme";

export default function ThemeToggle({ className }: { className?: string }) {
  const t = useTranslations("theme");
  const theme = useSyncExternalStore(subscribeTheme, readTheme, () => DEFAULT_THEME);
  const next = theme === "starlight" ? "daylight" : "starlight";
  useEffect(syncThemeColor, [theme]);
  useLayoutEffect(restoreTheme, []);
  return (
    <button
      type="button"
      onClick={() => applyTheme(next)}
      aria-label={t("switchTo", { theme: t(next) })}
      title={t("switchTo", { theme: t(next) })}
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
        {theme === "starlight" ? (
          <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a7 7 0 1 0 10.5 10.5Z" />
        ) : (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </>
        )}
      </svg>
    </button>
  );
}
