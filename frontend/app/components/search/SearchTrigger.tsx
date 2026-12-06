"use client";

import { useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { Icon } from "@/app/components/shell/icons";
import { useShellStrings } from "@/app/components/shell/strings";
import { iconButtonClasses } from "@/app/components/ui/Button";
import { cn } from "@/lib/cn";
import { openSearch } from "./events";

const noop = () => () => {};
const isApple = () => /Mac|iPhone|iPad/.test(navigator.platform);

export function useShortcutLabel(): string {
  const apple = useSyncExternalStore(noop, isApple, () => false);
  return apple ? "⌘K" : "Ctrl K";
}

interface SearchTriggerProps {
  variant?: "bar" | "icon" | "hero";
  short?: boolean;
  className?: string;
}

export default function SearchTrigger({ variant = "bar", short, className }: SearchTriggerProps) {
  const t = useTranslations("nav");
  const s = useShellStrings();
  const shortcut = useShortcutLabel();

  if (variant === "icon") {
    return (
      <button
        type="button"
        onClick={openSearch}
        aria-label={t("search")}
        aria-haspopup="dialog"
        className={cn(iconButtonClasses(), className)}
      >
        <Icon name="search" />
      </button>
    );
  }

  if (variant === "hero") {
    return (
      <button
        type="button"
        onClick={openSearch}
        aria-label={s.searchTriggerLong}
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+K Meta+K"
        className={cn(
          "on-sheet group/search flex w-full max-w-[35rem] cursor-pointer items-center gap-2.5 rounded-full border-4 border-sheet-border bg-sheet py-1.5 pr-1.5 pl-4 text-left text-base text-muted shadow-drop transition-transform duration-150 active:translate-y-0.5 sm:py-2 sm:pr-2 sm:pl-[1.375rem] sm:text-lead",
          className,
        )}
      >
        <Icon name="search" className="size-5" />
        <span className="min-w-0 flex-1 truncate">{s.searchPlaceholder}</span>
        <span className="inline-flex min-h-10 items-center rounded-full bg-action px-[1.125rem] font-display text-base leading-none font-extrabold text-action-ink shadow-btn group-hover/search:brightness-105">
          {t("search")}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={openSearch}
      aria-label={s.searchTriggerLong}
      aria-haspopup="dialog"
      aria-keyshortcuts="Control+K Meta+K"
      className={cn(
        "on-sheet h-[2.375rem] cursor-pointer items-center gap-2 rounded-full bg-sheet px-3.5 text-left text-small text-muted transition-colors duration-150 hover:text-ink",
        short ? "min-w-[8.75rem]" : "min-w-[11.5rem]",
        className ?? "flex w-full",
      )}
    >
      <Icon name="search" className="size-4" />
      <span className="min-w-0 flex-1 truncate">{short ? t("search") : s.searchTriggerLong}</span>
      <kbd className="rounded-md bg-panel-edge px-1.5 py-0.5 text-micro leading-none font-bold whitespace-nowrap text-ink">
        {shortcut}
      </kbd>
    </button>
  );
}
