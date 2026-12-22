"use client";

import { useSyncExternalStore, type KeyboardEvent, type MouseEvent } from "react";
import { useTranslations } from "next-intl";
import { Icon } from "@/app/components/shell/icons";
import { useShellStrings } from "@/app/components/shell/strings";
import { iconButtonClasses } from "@/app/components/ui/Button";
import { cn } from "@/lib/cn";
import { openSearch, openSearchAt } from "./events";

const noop = () => () => {};
const isApple = () => /Mac|iPhone|iPad/.test(navigator.platform);

export function useShortcutLabel(): string {
  const apple = useSyncExternalStore(noop, isApple, () => false);
  return apple ? "⌘K" : "Ctrl K";
}

function openHere(event: MouseEvent<HTMLButtonElement>): void {
  openSearchAt(event.currentTarget);
}

function typeHere(event: KeyboardEvent<HTMLButtonElement>): void {
  if (event.ctrlKey || event.metaKey || event.altKey || event.nativeEvent.isComposing) return;
  if (event.key.length !== 1 || event.key === " ") return;
  event.preventDefault();
  openSearchAt(event.currentTarget, event.key);
}

interface SearchTriggerProps {
  variant?: "bar" | "icon" | "hero";
  short?: boolean;
  large?: boolean;
  className?: string;
}

export default function SearchTrigger({
  variant = "bar",
  short,
  large,
  className,
}: SearchTriggerProps) {
  const t = useTranslations("nav");
  const s = useShellStrings();
  const shortcut = useShortcutLabel();

  if (variant === "icon") {
    return (
      <button
        type="button"
        onClick={() => openSearch()}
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
        onClick={openHere}
        onKeyDown={typeHere}
        aria-label={s.searchTriggerLong}
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+K Meta+K"
        data-hero-search=""
        className={cn(
          "group/search flex w-full max-w-[35rem] cursor-text items-stretch gap-2 text-left text-base",
          className,
        )}
      >
        <span className="on-sheet flex min-h-12 min-w-0 flex-1 items-center gap-2.5 rounded-ctl bg-surface-flat px-4 text-muted sm:min-h-14 sm:text-lead">
          <Icon name="search" className="size-5 flex-none" />
          <span className="min-w-0 flex-1 truncate">{s.searchPlaceholder}</span>
        </span>
        <span className="inline-flex min-h-12 items-center rounded-ctl bg-action px-5 text-small leading-none font-extrabold text-action-ink group-hover/search:bg-action-press sm:min-h-14 max-sm:w-12 max-sm:justify-center max-sm:px-0">
          <Icon name="search" className="size-5 sm:hidden" />
          <span className="max-sm:sr-only">{t("search")}</span>
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={openHere}
      onKeyDown={typeHere}
      aria-label={s.searchTriggerLong}
      aria-haspopup="dialog"
      aria-keyshortcuts="Control+K Meta+K"
      className={cn(
        "cursor-text items-center gap-2 rounded-ctl bg-raise text-left text-muted transition-colors duration-150 hover:bg-night-3 hover:text-ink",
        large ? "h-11 px-4 text-small" : "h-11 px-3.5 text-small",
        short ? "min-w-[8.75rem]" : "min-w-[11.5rem]",
        className ?? "flex w-full",
      )}
    >
      <Icon name="search" className={large ? "size-5" : "size-4"} />
      <span className="min-w-0 flex-1 truncate">
        {short ? t("search") : large ? s.searchPlaceholder : s.searchTriggerLong}
      </span>
      <kbd className="rounded-[5px] border border-night-line px-1.5 py-0.5 text-micro leading-none font-bold whitespace-nowrap text-muted max-sm:hidden pointer-coarse:hidden">
        {shortcut}
      </kbd>
    </button>
  );
}
