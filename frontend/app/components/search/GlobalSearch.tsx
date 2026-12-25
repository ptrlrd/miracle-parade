"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { tableHref } from "@/lib/table-href";
import { ArrowRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCommunitySections } from "@/app/components/shell/community-sections";
import Modal from "@/app/components/shell/Modal";
import { Icon } from "@/app/components/shell/icons";
import { NAV_ITEMS, type NavItem, type NavItemKey } from "@/app/components/shell/nav";
import { SectionArt } from "@/app/components/shell/SectionArt";
import { useShellStrings } from "@/app/components/shell/strings";
import { Badge, IconTile } from "@/app/components/ui";
import { ArtMark } from "@/app/components/icons/ArtMark";
import { Link, useRouter } from "@/i18n/navigation";
import type { DataHit, SearchGroup, SearchResponse, SearchResult } from "@/lib/api";
import type { EntityKind } from "@/types/game-data";
import { cn } from "@/lib/cn";
import { communitySectionHref, type CommunitySection } from "@/lib/community";
import { countSearch } from "@/lib/pulse";
import { itemNumber, loadSearchIndex, searchIndex, type PreparedEntry } from "@/lib/search-index";
import { searchSitePages, type SitePage } from "@/lib/site-search";
import {
  CRITTER_CATEGORIES,
  CLOTHING_CATEGORIES,
  FURNITURE_CATEGORIES,
  ITEM_CATEGORIES,
  type CritterCategory,
  type ClothingCategory,
  type FurnitureCategory,
  type ItemCategory,
} from "@/types/game-data";
import { OPEN_SEARCH_EVENT, type SearchAnchor, type SearchRequest } from "./events";
import { SourceLine } from "./SourceLine";
import { clearRecent, readRecent, rememberSearch } from "./recent";

const DEBOUNCE_MS = 150;
const PER_GROUP = 6;
const PAGE_HITS = 5;
const MAX_QUERY = 80;
const LIST_ID = "global-search-list";
const ANCHOR_INSET = 12;
const ANCHOR_MIN_WIDTH = 448;
const ANCHOR_MIN_VIEWPORT = 640;
const VIEWPORT_MARGIN = 8;
const optionId = (index: number) => `global-search-option-${index}`;
const BROWSE_KEYS: readonly NavItemKey[] = ["neighbors", "gallery", "furniture", "recipes", "starsea", "guides"];
const BROWSE_NAV = BROWSE_KEYS.flatMap((key) => NAV_ITEMS.filter((item) => item.key === key));

type Item =
  | { type: "page"; page: SitePage }
  | { type: "result"; result: SearchResult }
  | { type: "data"; hit: DataHit }
  | { type: "dataGroup"; hits: DataHit[] }
  | { type: "more"; kind: EntityKind; count: number }
  | { type: "recent"; query: string }
  | { type: "jump"; nav: NavItem }
  | { type: "community"; section: CommunitySection };

interface Section {
  key: string;
  label: string;
  start: number;
  items: Item[];
}

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

function isCritterCategory(value: string | undefined): value is CritterCategory {
  return (CRITTER_CATEGORIES as readonly string[]).includes(value ?? "");
}

function isClothingCategory(value: string | undefined): value is ClothingCategory {
  return (CLOTHING_CATEGORIES as readonly string[]).includes(value ?? "");
}

function isItemCategory(value: string | undefined): value is ItemCategory {
  return (ITEM_CATEGORIES as readonly string[]).includes(value ?? "");
}

function isFurnitureCategory(value: string | undefined): value is FurnitureCategory {
  return (FURNITURE_CATEGORIES as readonly string[]).includes(value ?? "");
}

function Highlight({ text, query }: { text: string; query: string }) {
  const at = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1;
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <mark className="rounded-[4px] bg-highlight/60 px-px font-extrabold text-ink">{text.slice(at, at + query.length)}</mark>
      {text.slice(at + query.length)}
    </>
  );
}

function dataGroupHref(hits: DataHit[]): string {
  return hits.every((hit) => hit.href === hits[0].href) ? hits[0].href : tableHref(hits[0].key);
}

function anchoredFrame(anchor: SearchAnchor | undefined): { top: number; left: number; width: number } | null {
  if (!anchor || window.innerWidth < ANCHOR_MIN_VIEWPORT) return null;
  const width = Math.min(
    Math.max(anchor.width + ANCHOR_INSET * 2, ANCHOR_MIN_WIDTH),
    window.innerWidth - VIEWPORT_MARGIN * 2,
  );
  const centered = anchor.left + anchor.width / 2 - width / 2;
  const left = Math.min(Math.max(centered, VIEWPORT_MARGIN), window.innerWidth - width - VIEWPORT_MARGIN);
  return { top: Math.max(anchor.top - ANCHOR_INSET, VIEWPORT_MARGIN), left, width };
}

export default function GlobalSearch({ pages }: { pages: SitePage[] }) {
  const [request, setRequest] = useState<SearchRequest | null>(null);

  useEffect(() => {
    function onKeyDown(e: globalThis.KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setRequest((value) => (value ? null : {}));
      } else if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey && !isEditable(e.target)) {
        e.preventDefault();
        setRequest({});
      }
    }
    const onOpen = (event: Event) => setRequest((event as CustomEvent<SearchRequest>).detail ?? {});
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener(OPEN_SEARCH_EVENT, onOpen);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(OPEN_SEARCH_EVENT, onOpen);
    };
  }, []);

  const close = useCallback(() => setRequest(null), []);
  return request ? <SearchDialog request={request} pages={pages} onClose={close} /> : null;
}

function SearchDialog({
  request,
  pages,
  onClose,
}: {
  request: SearchRequest;
  pages: SitePage[];
  onClose: () => void;
}) {
  const locale = useLocale();
  const t = useTranslations();
  const s = useShellStrings();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const [frame] = useState(() => anchoredFrame(request.anchor));
  const [query, setQuery] = useState(() => (request.seed ?? "").slice(0, MAX_QUERY));
  const [selected, setSelected] = useState(0);
  const [recent, setRecent] = useState<string[]>(readRecent);
  const [fetched, setFetched] = useState<{
    query: string;
    groups: SearchGroup[];
    data: DataHit[];
    failed: boolean;
  } | null>(null);

  const [index, setIndex] = useState<PreparedEntry[] | null>(null);
  const communitySections = useCommunitySections();

  useEffect(() => {
    let current = true;
    loadSearchIndex(locale)
      .then((entries) => {
        if (current) setIndex(entries);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [locale]);

  useEffect(() => {
    const input = inputRef.current;
    input?.setSelectionRange(input.value.length, input.value.length);
  }, []);

  const trimmed = query.trim();
  const active = trimmed.length > 0;
  const [expanded, setExpanded] = useState<EntityKind[]>([]);
  const instant = useMemo(
    () => (index && active ? searchIndex(index, trimmed, Number.POSITIVE_INFINITY) : []),
    [index, active, trimmed],
  );
  const pageHits = useMemo(
    () => (active ? searchSitePages(pages, trimmed, PAGE_HITS) : []),
    [pages, active, trimmed],
  );
  const groups = useMemo(
    () => (instant.length > 0 ? instant : (fetched?.groups ?? [])),
    [instant, fetched],
  );
  const loading = active && instant.length === 0 && fetched?.query !== trimmed;
  const failed = active && !loading && !!fetched?.failed;

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      const url = `/api/search?q=${encodeURIComponent(trimmed)}&lang=${locale}&limit=${PER_GROUP}`;
      fetch(url, { signal: controller.signal })
        .then((response) => {
          if (!response.ok) throw new Error(`search ${response.status}`);
          return response.json() as Promise<SearchResponse>;
        })
        .then((data) => setFetched({ query: trimmed, groups: data.groups, data: data.data ?? [], failed: false }))
        .catch(() => {
          if (!controller.signal.aborted) setFetched({ query: trimmed, groups: [], data: [], failed: true });
        });
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed, active, locale]);

  const sections = useMemo<Section[]>(() => {
    const out: Section[] = [];
    let start = 0;
    const push = (key: string, label: string, items: Item[]) => {
      if (items.length === 0) return;
      out.push({ key, label, start, items });
      start += items.length;
    };
    if (active) {
      push(
        "pages",
        s.searchPages,
        pageHits.map((page): Item => ({ type: "page", page })),
      );
      for (const group of groups) {
        const open = expanded.includes(group.kind);
        const shown = open ? group.results : group.results.slice(0, PER_GROUP);
        const hidden = group.results.length - shown.length;
        push(group.kind, t(`kindsPlural.${group.kind}`), [
          ...shown.map((result): Item => ({ type: "result", result })),
          ...(hidden > 0 ? [{ type: "more", kind: group.kind, count: hidden } as const] : []),
        ]);
      }
      const tables = new Map<string, DataHit[]>();
      for (const hit of fetched?.data ?? []) tables.set(hit.key, [...(tables.get(hit.key) ?? []), hit]);
      push(
        "data",
        t("shell.searchFacts"),
        [...tables.values()].map((hits): Item => (hits.length === 1 ? { type: "data", hit: hits[0] } : { type: "dataGroup", hits })),
      );
    } else {
      push(
        "recent",
        s.searchRecent,
        recent.map((q) => ({ type: "recent", query: q })),
      );
      push(
        "jump",
        s.searchJump,
        [
          ...NAV_ITEMS.map((nav): Item => ({ type: "jump", nav })),
          ...communitySections.map((section): Item => ({ type: "community", section })),
        ],
      );
    }
    return out;
  }, [active, communitySections, expanded, fetched, groups, pageHits, recent, s, t]);

  const items = useMemo(() => sections.flatMap((section) => section.items), [sections]);
  const current = Math.min(selected, Math.max(items.length - 1, 0));
  const currentItem: Item | undefined = items[current];

  const settled = useRef<{ query: string; found: number } | null>(null);
  const [enterFor, setEnterFor] = useState<string | null>(null);
  useEffect(() => {
    if (enterFor === null || loading) return;
    if (enterFor !== trimmed) return;
    const first = items[0];
    if (first?.type !== "result" && first?.type !== "page") return;
    rememberSearch(trimmed);
    settled.current = null;
    countSearch(trimmed, locale, items.length, true);
    onClose();
    router.push(first.type === "page" ? first.page.href : first.result.href);
  }, [enterFor, loading, trimmed, items, onClose, router, locale]);

  useEffect(() => {
    settled.current = active && !loading ? { query: trimmed, found: items.length } : null;
  }, [active, loading, trimmed, items]);
  useEffect(
    () => () => {
      const left = settled.current;
      if (left && left.found === 0) countSearch(left.query, locale, 0, false);
    },
    [locale],
  );

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>(`#${optionId(current)}`)
      ?.scrollIntoView({ block: "nearest" });
  }, [current]);

  function changeQuery(value: string) {
    setQuery(value);
    setExpanded([]);
    setSelected(0);
    setEnterFor(null);
  }

  function commit() {
    if (active) {
      rememberSearch(trimmed);
      countSearch(trimmed, locale, items.length, true);
      settled.current = null;
    }
    onClose();
  }

  function activate(item: Item) {
    if (item.type === "recent") {
      changeQuery(item.query);
      inputRef.current?.focus();
      return;
    }
    if (item.type === "more") {
      setExpanded((kinds) => [...kinds, item.kind]);
      inputRef.current?.focus();
      return;
    }
    commit();
    router.push(
      item.type === "page"
        ? item.page.href
        : item.type === "result"
        ? item.result.href
        : item.type === "data"
          ? item.hit.href
          : item.type === "dataGroup"
            ? dataGroupHref(item.hits)
          : item.type === "community"
            ? communitySectionHref(item.section.slug)
            : item.nav.href,
    );
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.nativeEvent.isComposing) return;
    const last = items.length - 1;
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        if (last >= 0) setSelected(current >= last ? 0 : current + 1);
        break;
      case "ArrowUp":
        e.preventDefault();
        if (last >= 0) setSelected(current <= 0 ? last : current - 1);
        break;
      case "Home":
        if (last >= 0 && active) {
          e.preventDefault();
          setSelected(0);
        }
        break;
      case "End":
        if (last >= 0 && active) {
          e.preventDefault();
          setSelected(last);
        }
        break;
      case "Enter":
        if (e.target instanceof HTMLButtonElement) break;
        e.preventDefault();
        if (loading && currentItem?.type !== "page") setEnterFor(trimmed);
        else if (currentItem) activate(currentItem);
        break;
    }
  }

  const total = items.length;
  const rowClass = (index: number) =>
    cn(
      "flex w-full cursor-pointer items-center gap-3 rounded-ctl px-2.5 py-1.5 text-left outline-none",
      index === current && "bg-panel ring-2 ring-rule-strong ring-inset",
    );

  function renderItem(item: Item, index: number) {
    const common = {
      id: optionId(index),
      role: "option" as const,
      "aria-selected": index === current,
      tabIndex: -1,
      onMouseMove: () => setSelected(index),
      className: rowClass(index),
    };
    if (item.type === "recent") {
      return (
        <button key={`recent-${item.query}`} type="button" {...common} onClick={() => activate(item)}>
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-ctl bg-panel-edge text-ink">
            <Icon name="history" />
          </span>
          <span className="min-w-0 flex-1 truncate text-small">{item.query}</span>
        </button>
      );
    }
    if (item.type === "more") {
      return (
        <button key={`more-${item.kind}`} type="button" {...common} onClick={() => activate(item)}>
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-ctl bg-panel-edge text-ink">
            <Icon name="chevron" className="size-4 rotate-90" />
          </span>
          <span className="min-w-0 flex-1 truncate text-small font-extrabold text-ink">
            {t("shell.searchMore", { count: item.count })}
          </span>
        </button>
      );
    }
    if (item.type === "page") {
      const { page } = item;
      return (
        <Link key={`page-${page.href}`} href={page.href} {...common} onClick={commit}>
          <ArtMark name={page.art} className="size-10 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-small font-extrabold">
              <Highlight text={page.title} query={trimmed} />
            </span>
            {page.description && <span className="block truncate text-fine text-muted">{page.description}</span>}
          </span>
          <Badge className="shrink-0 bg-panel text-muted">{page.tool ? s.searchToolBadge : s.searchPageBadge}</Badge>
        </Link>
      );
    }
    if (item.type === "dataGroup") {
      const [table] = item.hits[0].description.split(" · ");
      return (
        <Link key={`data-${item.hits[0].key}`} href={dataGroupHref(item.hits)} {...common} onClick={commit}>
          <SectionArt section="systems" className="size-10 rounded-[0.875rem]" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-small font-extrabold">
              {table || item.hits[0].key}{" "}
              <span className="font-bold text-muted">({t("shell.searchMatches", { count: item.hits.length })})</span>
            </span>
            <span className="block truncate text-fine text-muted">
              {item.hits.map((hit, n) => (
                <span key={`${hit.href}-${hit.name}`}>
                  {n > 0 && ", "}
                  <Highlight text={hit.name} query={trimmed} />
                </span>
              ))}
            </span>
          </span>
        </Link>
      );
    }
    if (item.type === "data") {
      const [table, ...part] = item.hit.description.split(" · ");
      return (
        <Link key={`data-${item.hit.href}-${item.hit.name}`} href={item.hit.href} {...common} onClick={commit}>
          <SectionArt section="systems" className="size-10 rounded-[0.875rem]" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-small font-extrabold">
              {table && <span className="font-bold text-muted">{table}: </span>}
              <Highlight text={item.hit.name} query={trimmed} />
            </span>
            {part.length > 0 && <span className="block truncate text-fine text-muted">{part.join(" · ")}</span>}
          </span>
        </Link>
      );
    }
    if (item.type === "jump") {
      return (
        <Link key={`jump-${item.nav.key}`} href={item.nav.href} {...common} onClick={commit}>
          <SectionArt section={item.nav.key} className="size-10 rounded-[0.875rem]" />
          <span className="min-w-0 flex-1 truncate font-display text-lead font-extrabold">
            {t(`nav.${item.nav.key}`)}
          </span>
        </Link>
      );
    }
    if (item.type === "community") {
      return (
        <Link
          key={`community-${item.section.slug}`}
          href={communitySectionHref(item.section.slug)}
          {...common}
          onClick={commit}
        >
          <SectionArt section="community" className="size-10 rounded-[0.875rem]" />
          <span className="min-w-0 flex-1 truncate font-display text-lead font-extrabold">
            {item.section.name}
          </span>
        </Link>
      );
    }
    const { result } = item;
    const matchNote = result.matchedBy
      ? result.matchedBy === "id"
        ? t("shell.searchMatchId", { value: itemNumber(result.id) ?? "" })
        : t("shell.searchMatchNo", { value: result.catalogNo })
      : null;
    return (
      <Link key={result.id} href={result.href} {...common} onClick={commit}>
        <IconTile entity={result.art} size="md" className="size-10" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-small font-extrabold">
            <Highlight text={result.name} query={trimmed} />
          </span>
          {matchNote && (
            <span className="block truncate text-fine font-bold tabular-nums text-muted sm:hidden">{matchNote}</span>
          )}
          <SourceLine result={result} className="block truncate text-fine font-bold text-muted" />
          {result.description && (
            <span className="block truncate text-fine text-muted">{result.description}</span>
          )}
        </span>
        {matchNote && (
          <span className="hidden shrink-0 text-fine font-bold tabular-nums text-muted sm:block">{matchNote}</span>
        )}
        <Badge className="shrink-0 bg-panel text-muted">
          {result.kind === "critter" && isCritterCategory(result.category)
            ? t(`critterCategory.${result.category}`)
            : result.kind === "furniture" && isFurnitureCategory(result.category)
              ? t(`furnitureCategory.${result.category}`)
              : result.kind === "clothing" && isClothingCategory(result.category)
                ? t(`clothingCategory.${result.category}`)
                : result.kind === "item" && isItemCategory(result.category)
                  ? t(`itemCategory.${result.category}`)
                  : t(`kinds.${result.kind}`)}
        </Badge>
      </Link>
    );
  }

  return (
    <Modal
      onClose={onClose}
      label={t("nav.search")}
      initialFocus={inputRef}
      scrim={frame ? "bg-scrim/25" : undefined}
      className={frame ? "items-start justify-start" : "items-start justify-center sm:px-6 sm:pt-[12vh]"}
    >
      <div
        onKeyDown={onKeyDown}
        style={
          frame
            ? {
                position: "absolute",
                top: frame.top,
                left: frame.left,
                width: frame.width,
                maxHeight: `calc(100dvh - ${frame.top + VIEWPORT_MARGIN}px)`,
              }
            : undefined
        }
        className={cn(
          "sheet flex w-full flex-col overflow-hidden shadow-pop",
          frame
            ? "h-auto"
            : "h-dvh max-sm:rounded-none max-sm:border-0 sm:h-auto sm:max-h-[72vh] sm:max-w-xl",
        )}
      >
        <div className="m-2.5 mb-1 flex items-center gap-2 rounded-ctl border-2 border-line bg-paper py-1 pr-1.5 pl-4 transition-colors duration-150 has-[input:focus-visible]:border-ink">
          <Icon name="search" className={cn("text-ink", loading && "motion-safe:animate-pulse")} />
          <input
            ref={inputRef}
            type="text"
            inputMode="search"
            enterKeyHint="search"
            value={query}
            maxLength={MAX_QUERY}
            onChange={(e) => changeQuery(e.target.value)}
            placeholder={s.searchPlaceholder}
            aria-label={t("nav.search")}
            role="combobox"
            aria-expanded={total > 0}
            aria-controls={LIST_ID}
            aria-activedescendant={currentItem ? optionId(current) : undefined}
            aria-autocomplete="list"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            className="h-10 min-w-0 flex-1 bg-transparent text-base font-bold text-ink outline-none placeholder:font-semibold placeholder:text-muted"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                changeQuery("");
                inputRef.current?.focus();
              }}
              aria-label={s.searchClear}
              className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-ctl text-ink hover:bg-raise"
            >
              <Icon name="close" className="size-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={s.close}
            className="inline-flex min-h-10 shrink-0 cursor-pointer items-center rounded-ctl bg-panel-edge px-3 text-fine font-extrabold text-ink hover:brightness-95 sm:min-h-8"
          >
            <span className="sm:hidden">{s.cancel}</span>
            <kbd className="hidden font-sans sm:inline">Esc</kbd>
          </button>
        </div>

        {!active && recent.length > 0 && (
          <div className="flex justify-end px-4 pt-2">
            <button
              type="button"
              onClick={() => {
                clearRecent();
                setRecent([]);
                setSelected(0);
                inputRef.current?.focus();
              }}
              className="link cursor-pointer text-fine"
            >
              {s.searchClearRecentLong}
            </button>
          </div>
        )}

        <div
          ref={listRef}
          id={LIST_ID}
          role="listbox"
          aria-label={t("nav.search")}
          aria-busy={loading}
          className={cn(
            "min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 transition-opacity",
            loading && total > 0 && "opacity-60",
          )}
        >
          {sections.map((section) => (
            <div key={section.key} role="group" aria-label={section.label} className="mb-1">
              <div
                role="presentation"
                aria-hidden
                className="mx-2.5 mt-2 mb-1 border-b border-line-strong pb-0.5 font-display text-small font-extrabold text-ink"
              >
                {section.label}
              </div>
              {section.items.map((item, i) => renderItem(item, section.start + i))}
            </div>
          ))}

          {active && total > 0 && (
            <Link
              href={`/search?q=${encodeURIComponent(trimmed)}`}
              onClick={commit}
              className="link mx-2.5 mt-1 inline-flex min-h-11 items-center gap-1.5 text-small"
            >
              {t("shell.searchSeeAll", { query: trimmed })}
              <ArrowRight aria-hidden className="size-4" strokeWidth={2.6} />
            </Link>
          )}

          {active && !loading && total === 0 && (
            <div className="px-4 py-10 text-center">
              <p className="text-small text-ink">
                {failed ? (
                  s.searchError
                ) : (
                  <>
                    {s.searchNoResults} <span className="font-extrabold">“{trimmed}”</span>
                  </>
                )}
              </p>
              {!failed && (
                <>
                  <p className="mt-1 text-fine text-muted">{s.searchNoResultsHint}</p>
                  <ul className="mt-4 flex flex-wrap justify-center gap-2">
                    {BROWSE_NAV.map((nav) => (
                      <li key={nav.key}>
                        <Link
                          href={nav.href}
                          onClick={onClose}
                          className="inline-flex min-h-11 items-center gap-2 rounded-ctl border-2 border-line bg-chip py-1 pr-3.5 pl-1.5 text-small font-extrabold text-ink transition-colors duration-150 hover:border-line-strong"
                        >
                          <SectionArt section={nav.key} className="size-8 rounded-[0.625rem]" />
                          {t(`nav.${nav.key}`)}
                        </Link>
                      </li>
                    ))}
                  </ul>
                  <Link
                    href="/gallery?type=wild"
                    onClick={onClose}
                    className="link mt-2 inline-flex min-h-11 items-center text-small font-bold"
                  >
                    {t("where.browseAll")}
                  </Link>
                </>
              )}
            </div>
          )}
          {active && loading && total === 0 && (
            <p className="px-4 py-10 text-center text-sm text-muted">{s.searchLoading}...</p>
          )}
        </div>

        <p role="status" aria-live="polite" className="sr-only">
          {active && !loading ? `${total} ${s.searchResultCount}` : ""}
        </p>

        <div className="hidden items-center gap-4 border-t-2 border-panel bg-panel/60 px-4 py-2 text-fine text-muted sm:flex">
          <span>
            <kbd className="font-sans font-extrabold text-ink">↑↓</kbd> {s.hintNavigate}
          </span>
          <span>
            <kbd className="font-sans font-extrabold text-ink">Enter</kbd> {s.hintOpen}
          </span>
          <span>
            <kbd className="font-sans font-extrabold text-ink">Esc</kbd> {s.hintClose}
          </span>
        </div>
      </div>
    </Modal>
  );
}
