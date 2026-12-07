"use client";

import { Suspense, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import NextLink from "next/link";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { HTML_LANG, LOCALE_NAMES, LOCALES, type Locale } from "@/i18n/locales";
import { getPathname, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { Icon } from "./icons";

interface SwitcherProps {
  className?: string;
  onNavigate?: () => void;
}

const MOVES: Record<string, (index: number, count: number) => number> = {
  ArrowDown: (index, count) => (index + 1) % count,
  ArrowRight: (index, count) => (index + 1) % count,
  ArrowUp: (index, count) => (index - 1 + count) % count,
  ArrowLeft: (index, count) => (index - 1 + count) % count,
  Home: () => 0,
  End: (_, count) => count - 1,
};

function LocaleMenu({ pathname, className, onNavigate }: SwitcherProps & { pathname: string }) {
  const locale = useLocale() as Locale;
  const t = useTranslations("nav");
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    list.current?.querySelector<HTMLElement>('[aria-current="true"]')?.focus();
    function closeOutside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!open) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      trigger.current?.focus();
      return;
    }
    const move = MOVES[event.key];
    if (!move) return;
    const links = [...(list.current?.querySelectorAll<HTMLElement>("a") ?? [])];
    if (links.length === 0) return;
    event.preventDefault();
    const at = links.indexOf(document.activeElement as HTMLElement);
    links[move(at < 0 ? -1 : at, links.length)]?.focus();
  }

  return (
    <div
      ref={root}
      className={cn("relative", className)}
      onKeyDown={onKeyDown}
      onBlur={(event) => {
        if (open && event.relatedTarget && !root.current?.contains(event.relatedTarget as Node)) {
          setOpen(false);
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`${t("language")}: ${LOCALE_NAMES[locale]}`}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex min-h-10 max-w-44 cursor-pointer items-center gap-1.5 rounded-full bg-raise py-1 pr-2 pl-2.5 text-small font-extrabold text-ink transition-[filter] duration-150 hover:brightness-110"
      >
        <Icon name="globe" className="size-[1.125rem] shrink-0" />
        <span className="truncate" lang={HTML_LANG[locale]}>
          {LOCALE_NAMES[locale]}
        </span>
        <Icon
          name="chevron"
          className={cn(
            "size-4 shrink-0 rotate-90 transition-transform duration-150",
            open && "-rotate-90",
          )}
        />
      </button>
      <ul
        ref={list}
        id={listId}
        hidden={!open}
        aria-label={t("language")}
        className="on-sheet absolute top-full right-0 z-40 mt-2 grid w-[min(21rem,calc(100vw-2.5rem))] grid-cols-2 gap-1 rounded-panel border-4 border-sheet-border bg-sheet p-2 text-left shadow-pop"
      >
        {LOCALES.map((code) => (
          <li key={code} className="min-w-0">
            <NextLink
              href={getPathname({ href: pathname, locale: code })}
              hrefLang={HTML_LANG[code]}
              lang={HTML_LANG[code]}
              prefetch={false}
              aria-current={code === locale ? "true" : undefined}
              onClick={() => {
                setOpen(false);
                onNavigate?.();
              }}
              className={cn(
                "flex min-h-10 items-center rounded-ctl px-3 text-small font-extrabold transition-colors duration-150",
                code === locale ? "bg-ink text-surface" : "text-ink hover:bg-raise",
              )}
            >
              <span className="truncate">{LOCALE_NAMES[code]}</span>
            </NextLink>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CurrentPathMenu(props: SwitcherProps) {
  const query = useSearchParams().toString();
  const pathname = usePathname();
  return <LocaleMenu pathname={query ? `${pathname}?${query}` : pathname} {...props} />;
}

export default function LocaleSwitcher({ className = "inline-flex", onNavigate }: SwitcherProps) {
  return (
    <Suspense fallback={<LocaleMenu pathname="/" className={className} onNavigate={onNavigate} />}>
      <CurrentPathMenu className={className} onNavigate={onNavigate} />
    </Suspense>
  );
}
