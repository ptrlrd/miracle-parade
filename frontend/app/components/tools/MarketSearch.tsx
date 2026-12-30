"use client";

import { useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Icon } from "@/app/components/shell/icons";
import { useShellStrings } from "@/app/components/shell/strings";
import { IconTile, Tag } from "@/app/components/ui";
import { cn } from "@/lib/cn";
import {
  MAX_MARKET_QUERY,
  searchMarket,
  type MarketHit,
  type MarketSearchIndex,
} from "@/lib/market-board";

export function MarketSearch({
  index,
  compact = false,
  initialQuery = "",
  money,
  onChoose,
  onType,
  footer,
}: {
  index: MarketSearchIndex;
  compact?: boolean;
  initialQuery?: string;
  money: (amount: number) => string;
  onChoose: (hit: MarketHit) => void;
  onType?: () => void;
  footer?: (query: string, hits: readonly MarketHit[]) => ReactNode;
}) {
  const t = useTranslations("marketBoard");
  const s = useShellStrings();
  const uid = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(initialQuery);
  const [focused, setFocused] = useState(false);
  const [picked, setPicked] = useState(0);

  const hits = useMemo(() => searchMarket(index, query), [index, query]);
  const typed = query.trim() !== "";
  const open = typed && (focused || initialQuery === query);
  const active = Math.min(picked, Math.max(hits.length - 1, 0));
  const optionId = (at: number) => `${uid}-option-${at}`;

  function change(value: string) {
    setQuery(value.slice(0, MAX_MARKET_QUERY));
    setPicked(0);
    onType?.();
  }

  function choose(hit: MarketHit) {
    setQuery("");
    setPicked(0);
    onChoose(hit);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape") {
      if (!typed) return;
      event.preventDefault();
      change("");
      return;
    }
    if (!open || hits.length === 0) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setPicked((active + step + hits.length) % hits.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      choose(hits[active]);
    }
  }

  const note = (hit: MarketHit) => {
    if (!hit.posted) return t("search.notPosted");
    const planets = t("board.planets", { count: hit.planets ?? 0 });
    if (hit.best === undefined) return planets;
    if (hit.view === "crops") return money(hit.best);
    return `${t("board.from", { price: money(hit.best) })} · ${planets}`;
  };

  return (
    <div
      className="relative min-w-0"
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
    >
      <label
        htmlFor={`${uid}-input`}
        className={compact ? "sr-only" : "mb-1 block text-small font-bold"}
      >
        {t("search.label")}
      </label>
      <div
        className={cn(
          "flex items-center gap-2 rounded-ctl border border-line-strong bg-paper pr-1 pl-4 transition-colors duration-150 hover:border-line-strong has-[input:focus-visible]:border-ink",
          compact ? "py-0" : "py-0.5 sm:max-w-[30rem]",
        )}
      >
        <Icon name="search" className="text-ink" />
        <input
          ref={inputRef}
          id={`${uid}-input`}
          type="text"
          inputMode="search"
          enterKeyHint="search"
          value={query}
          maxLength={MAX_MARKET_QUERY}
          onChange={(event) => change(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={t("search.placeholder")}
          role="combobox"
          aria-expanded={open}
          aria-controls={`${uid}-list`}
          aria-activedescendant={open && hits.length > 0 ? optionId(active) : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          className={cn(
            "min-w-0 flex-1 bg-transparent text-base font-bold text-ink outline-none placeholder:font-semibold placeholder:text-muted",
            compact ? "h-11 sm:text-small" : "h-11",
          )}
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              change("");
              inputRef.current?.focus();
            }}
            aria-label={s.searchClear}
            className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-ctl text-ink hover:bg-raise"
          >
            <Icon name="close" className="size-4" />
          </button>
        )}
      </div>
      <p role="status" aria-live="polite" className="sr-only">
        {open ? t("search.count", { count: hits.length }) : ""}
      </p>
      <div
        hidden={!open}
        className={cn(
          "absolute inset-x-0 top-full z-drop mt-1.5 rounded-ctl border border-line-strong bg-paper p-1.5 shadow-pop",
          !compact && "sm:max-w-[30rem]",
        )}
      >
        <ul id={`${uid}-list`} role="listbox" aria-label={t("search.label")}>
          {hits.map((hit, at) => (
            <li
              key={`${hit.view}:${hit.id}`}
              id={optionId(at)}
              role="option"
              aria-selected={at === active}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setPicked(at)}
              onClick={() => choose(hit)}
              className={cn(
                "flex min-h-12 cursor-pointer items-center gap-2 rounded-[0.75rem] px-1.5 py-1",
                at === active && "bg-raise",
              )}
            >
              <IconTile entity={hit.art} size="sm" className={cn(!hit.posted && "opacity-60")} />
              <span className="min-w-0 flex-1 leading-tight">
                <span
                  className={cn(
                    "line-clamp-2 text-small font-extrabold break-words",
                    !hit.posted && "text-muted",
                  )}
                >
                  {hit.name}
                </span>
                <span className="block truncate text-fine text-muted tabular-nums">{note(hit)}</span>
              </span>
              <Tag className="shrink-0">{t(`views.${hit.view}`)}</Tag>
            </li>
          ))}
        </ul>
        {open && hits.length === 0 && (
          <p className="px-1.5 py-2 text-small text-muted">{t("search.none")}</p>
        )}
        {open && footer?.(query.trim(), hits)}
      </div>
    </div>
  );
}
