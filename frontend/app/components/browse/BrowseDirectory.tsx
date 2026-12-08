"use client";

import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  Suspense,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { FoundCount } from "@/app/components/found";
import { useFoundMap, useFoundReady } from "@/app/components/found/found-store";
import { useVisitorClock } from "@/app/components/home/clock";
import { hourLabel } from "@/app/components/home/today";
import {
  Badge,
  Button,
  buttonClasses,
  iconButtonClasses,
  inputClasses,
  SECTION_CLASS,
  Select,
  SectionMark,
} from "@/app/components/ui";
import { HTML_LANG } from "@/i18n/locales";
import { cn } from "@/lib/cn";
import { UNCOLLECTED_SEGMENTS } from "@/lib/entity-links";
import { BrowseGrid, BrowseTable } from "./BrowseResults";
import { FacetPanel } from "./FacetPanel";
import { HoverPreview, LinkPreviewContext, useHoverPreview } from "./HoverPreview";
import { CloseIcon, FilterIcon, GridIcon, LineIcon, ListIcon, SearchIcon } from "./icons";
import { SectionTabs } from "./SectionTabs";
import { StarseaLine } from "./StarseaLine";
import {
  activeFilterCount,
  applyState,
  clearFacet,
  clearFilters,
  hasFilters,
  nextSortForField,
  HOUR_NOW,
  parseState,
  serializeState,
  setHour,
  setView,
  toggleFacet,
  toggleFound,
} from "./state";
import type {
  BrowseConfig,
  BrowseData,
  BrowseState,
  BrowseViewMode,
  HourFilter,
} from "./types";

export interface BrowseDirectoryProps extends BrowseData {
  title: string;
  intro: string;
}

const URL_WRITE_DELAY = 250;
const CHUNK = 60;
const LOAD_AHEAD = "1200px 0px";

export function BrowseDirectory(props: BrowseDirectoryProps) {
  return (
    <Suspense fallback={<BrowseView {...props} search="" />}>
      <BrowseFromUrl {...props} />
    </Suspense>
  );
}

function BrowseFromUrl(props: BrowseDirectoryProps) {
  const search = useSearchParams().toString();
  return <BrowseView {...props} search={search} />;
}

function writeUrl(query: string) {
  const { pathname, hash } = window.location;
  window.history.replaceState(null, "", `${pathname}${query ? `?${query}` : ""}${hash}`);
}

function BrowseView({
  config,
  items: allItems,
  title,
  intro,
  search,
}: BrowseDirectoryProps & { search: string }) {
  const bs = useTranslations("browse");
  const bh = useTranslations("browseHour");
  const plate = useTranslations("plate");
  const lang = HTML_LANG[useLocale()];
  const uid = useId();
  const clockHour = useVisitorClock()?.hour ?? null;
  const [state, setState] = useState<BrowseState>(() => parseState(search, config));
  const [seen, setSeen] = useState(search);
  const [written, setWritten] = useState<string[]>([]);
  if (search !== seen) {
    setSeen(search);
    const at = written.lastIndexOf(search);
    if (at >= 0) {
      setWritten(written.slice(at + 1));
    } else {
      setWritten([]);
      setState(parseState(search, config));
    }
  }

  const pendingWrite = useRef<{ timer: ReturnType<typeof setTimeout>; query: string } | null>(null);
  const flush = useCallback((): string | null => {
    const pending = pendingWrite.current;
    if (!pending) return null;
    clearTimeout(pending.timer);
    pendingWrite.current = null;
    writeUrl(pending.query);
    return pending.query;
  }, []);
  useEffect(() => {
    const onLeave = () => void flush();
    document.addEventListener("click", onLeave, true);
    window.addEventListener("pagehide", onLeave);
    return () => {
      document.removeEventListener("click", onLeave, true);
      window.removeEventListener("pagehide", onLeave);
    };
  }, [flush]);

  const commit = useCallback(
    (next: BrowseState, options: { defer?: boolean } = {}) => {
      setState(next);
      if (pendingWrite.current) clearTimeout(pendingWrite.current.timer);
      const query = serializeState(next, config);
      setWritten((list) => (list.at(-1) === query ? list : [...list, query].slice(-12)));
      if (options.defer) {
        pendingWrite.current = { query, timer: setTimeout(flush, URL_WRITE_DELAY) };
      } else {
        pendingWrite.current = null;
        writeUrl(query);
      }
    },
    [config, flush],
  );

  const foundMap = useFoundMap();
  const foundReady = useFoundReady();
  const { items, counts } = useMemo(
    () =>
      applyState(
        allItems,
        state,
        config,
        lang,
        foundReady ? (id) => id in foundMap : undefined,
        clockHour,
      ),
    [allItems, state, config, lang, foundMap, foundReady, clockHour],
  );
  const shownIds = useMemo(() => items.map((item) => item.id), [items]);
  const stateKey = serializeState(state, config);
  const [loaded, setLoaded] = useState({ key: stateKey, count: CHUNK });
  const count = loaded.key === stateKey ? loaded.count : CHUNK;
  const visible = useMemo(() => items.slice(0, count), [items, count]);
  const more = count < items.length;
  const showMore = useCallback(
    () => setLoaded({ key: stateKey, count: count + CHUNK }),
    [stateKey, count],
  );
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = sentinel.current;
    if (!node || !more) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) showMore();
      },
      { rootMargin: LOAD_AHEAD },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [more, showMore]);
  const sort = config.sorts.find((s) => s.key === state.sort) ?? config.sorts[0];
  const filterCount = activeFilterCount(state);
  const filtered = hasFilters(state);
  const narrowed = items.length !== allItems.length;
  const plain = (chunks: ReactNode) => chunks;
  const countText = narrowed
    ? bs.rich("countSome", {
        shown: items.length,
        total: allItems.length,
        noun: config.noun,
        n: plain,
      })
    : bs.rich("countAll", { total: allItems.length, noun: config.noun, n: plain });

  const { active, handlersFor, linkHandlersFor } = useHoverPreview({ previewItems: true });

  const sheet = useRef<HTMLDialogElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);

  const onToggle = (facet: string, value: string) => commit(toggleFacet(state, facet, value));
  const onFound = (value: "yes" | "no") => commit(toggleFound(state, value));
  const onHour = (hour: HourFilter) => commit(setHour(state, hour));
  const onClearFacet = (facet: string) => commit(clearFacet(state, facet));
  const onClearAll = () => commit(clearFilters(state));
  const onSortField = (field: string) => {
    const next = nextSortForField(config, state.sort, field);
    if (next) commit({ ...state, sort: next });
  };

  const facetPanel = (layout: "band" | "sheet") => (
    <FacetPanel
      config={config}
      state={state}
      counts={counts}
      onToggle={onToggle}
      onFound={onFound}
      onHour={onHour}
      clockHour={clockHour}
      onClearFacet={onClearFacet}
      layout={layout}
      idPrefix={`${uid}${layout}`}
    />
  );

  return (
    <div className="container-page pt-5 sm:pt-8">
      <SectionTabs segment={config.segment} />
      <div className={cn("sheet flex flex-col gap-4 p-3.5 sm:p-[1.625rem]", SECTION_CLASS[config.segment])}>
        <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <SectionMark tone={config.segment} className="size-8 sm:size-9" />
              <h1>{title}</h1>
            </div>
            <p className="mt-2 max-w-[62ch] text-small sm:text-base">{intro}</p>
          </div>
          <p role="status" className="flex shrink-0 flex-wrap items-center gap-1.5 text-small">
            <Badge className="px-2.5 py-0.5 text-small">{countText}</Badge>
            {!UNCOLLECTED_SEGMENTS.includes(config.segment) && (
              <Badge className="px-2.5 py-0.5 text-small">
                <FoundCount ids={shownIds} /> {plate("foundLabel")}
              </Badge>
            )}
          </p>
        </header>

        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:flex">
          <div className="relative min-w-0 sm:flex-1">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted" />
            <input
              ref={searchInput}
              type="search"
              value={state.q}
              onChange={(event) => commit({ ...state, q: event.target.value }, { defer: true })}
              placeholder={config.searchPlaceholder}
              aria-label={bs("searchLabel")}
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="search"
              className={cn(
                inputClasses(),
                "pr-11 pl-10 [&::-webkit-search-cancel-button]:appearance-none",
              )}
            />
            {state.q && (
              <button
                type="button"
                aria-label={bs("clearSearch")}
                onClick={() => {
                  commit({ ...state, q: "" });
                  searchInput.current?.focus();
                }}
                className="absolute top-1/2 right-1 inline-flex size-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-ink hover:bg-raise"
              >
                <CloseIcon />
              </button>
            )}
          </div>

          <ViewToggle
            view={state.view}
            line={config.layout === "line"}
            onChange={(view) => commit(setView(state, view))}
          />

          <div className="col-span-2 flex items-center gap-2 sm:contents">
            <button
              type="button"
              onClick={() => sheet.current?.showModal()}
              className={cn(buttonClasses({ variant: "secondary" }), "lg:hidden")}
            >
              <FilterIcon />
              {bs("filters")}
              {filterCount > 0 && (
                <span className="inline-flex min-w-5 justify-center rounded-full bg-action px-1.5 text-fine leading-5 font-extrabold text-action-ink tabular-nums">
                  {filterCount}
                </span>
              )}
            </button>

            <label className="flex min-w-0 flex-1 items-center gap-2 sm:flex-none">
              <span className="sr-only text-small text-muted lg:not-sr-only">{bs("sortLabel")}</span>
              <Select
                value={state.sort}
                onChange={(event) => commit({ ...state, sort: event.target.value })}
                className="w-full sm:w-auto"
              >
                {config.sorts.map((option) => (
                  <option key={option.key} value={option.key}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </label>
          </div>
        </div>

        <section aria-label={bs("filtersTitle")} className="panel hidden lg:block">
          {facetPanel("band")}
        </section>

        {filtered && (
          <ul aria-label={bs("activeFilters")} className="flex flex-wrap items-center gap-1.5">
            {state.q.trim() && (
              <li>
                <ActiveChip
                  label={`${bs("searchChip")}: ${state.q.trim()}`}
                  onRemove={() => commit({ ...state, q: "" })}
                />
              </li>
            )}
            {config.facets.flatMap((facet) =>
              (state.facets[facet.key] ?? []).map((value) => (
                <li key={`${facet.key}:${value}`} className="lg:hidden">
                  <ActiveChip
                    label={`${facet.label}: ${
                      facet.options.find((o) => o.value === value)?.label ?? value
                    }`}
                    onRemove={() => onToggle(facet.key, value)}
                  />
                </li>
              )),
            )}
            {state.hour !== null && (
              <li className="lg:hidden">
                <ActiveChip
                  label={`${bh("label")}: ${
                    state.hour === HOUR_NOW ? bh("now") : hourLabel(state.hour)
                  }`}
                  onRemove={() => onHour(null)}
                />
              </li>
            )}
            {state.found !== "all" && (
              <li className="lg:hidden">
                <ActiveChip
                  label={bs(state.found === "yes" ? "foundYes" : "foundNo")}
                  onRemove={() => onFound(state.found as "yes" | "no")}
                />
              </li>
            )}
            <li>
              <Button variant="quiet" size="sm" onClick={onClearAll}>
                {bs("clearAll")}
              </Button>
            </li>
          </ul>
        )}

        {items.length === 0 ? (
          <div className="panel flex flex-col items-start gap-2 py-6">
            <h2>{bs("emptyTitle")}</h2>
            <p>{bs("emptyBody")}</p>
            {filtered && (
              <Button variant="primary" className="mt-2" onClick={onClearAll}>
                {bs("clearAll")}
              </Button>
            )}
          </div>
        ) : (
          <LinkPreviewContext value={linkHandlersFor}>
            {state.view === "list" ? (
              <BrowseTable
                items={visible}
                config={config}
                handlersFor={handlersFor}
                sort={sort}
                onSort={onSortField}
              />
            ) : config.layout === "line" ? (
              <StarseaLine items={visible} config={config} handlersFor={handlersFor} />
            ) : (
              <BrowseGrid items={visible} config={config} handlersFor={handlersFor} />
            )}
            {more && (
              <div ref={sentinel} className="flex justify-center pt-1">
                <Button variant="secondary" onClick={showMore}>
                  {bs("showMore", { count: items.length - count })}
                </Button>
              </div>
            )}
          </LinkPreviewContext>
        )}
      </div>

      <dialog
        ref={sheet}
        aria-labelledby={`${uid}sheet-title`}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        className="sheet mx-auto mt-auto mb-0 max-h-[85dvh] w-full max-w-xl flex-col overflow-hidden rounded-b-none border-b-0 p-0 shadow-none backdrop:bg-scrim/70 open:flex"
      >
        <div className="flex items-center justify-between gap-3 border-b-2 border-panel py-2 pr-2 pl-4">
          <h2 id={`${uid}sheet-title`} className="text-subhead">
            {bs("filtersTitle")}
          </h2>
          <button
            type="button"
            aria-label={bs("closeFilters")}
            onClick={() => sheet.current?.close()}
            className={iconButtonClasses()}
          >
            <CloseIcon />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">
          {facetPanel("sheet")}
        </div>
        <div className="flex items-center gap-2 border-t-2 border-panel px-4 pt-3 pb-4">
          <Button variant="quiet" onClick={onClearAll} disabled={!filtered}>
            {bs("clearAll")}
          </Button>
          <Button className="flex-1" onClick={() => sheet.current?.close()}>
            {bs("showResults")}
            <span className="tabular-nums">{items.length}</span>
          </Button>
        </div>
      </dialog>

      <HoverPreview active={active} config={config} />
    </div>
  );
}

function ViewToggle({
  view,
  line,
  onChange,
}: {
  view: BrowseViewMode;
  line: boolean;
  onChange: (view: BrowseViewMode) => void;
}) {
  const bs = useTranslations("browse");
  const options: { value: BrowseViewMode; label: string; icon: ReactNode }[] = [
    line
      ? { value: "grid", label: bs("viewLine"), icon: <LineIcon /> }
      : { value: "grid", label: bs("viewGrid"), icon: <GridIcon /> },
    { value: "list", label: bs("viewList"), icon: <ListIcon /> },
  ];
  return (
    <div
      role="group"
      aria-label={bs("viewLabel")}
      className="inline-flex shrink-0 gap-0.5 rounded-full bg-panel p-[3px] sm:order-last"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={view === option.value}
          aria-label={option.label}
          title={option.label}
          onClick={() => onChange(option.value)}
          className={cn(
            "inline-flex size-[2.375rem] cursor-pointer items-center justify-center rounded-full transition-colors duration-150 sm:size-[2.125rem]",
            view === option.value ? "bg-action text-action-ink" : "text-ink hover:bg-panel-edge",
          )}
        >
          {option.icon}
        </button>
      ))}
    </div>
  );
}

function ActiveChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  const bs = useTranslations("browse");
  return (
    <button
      type="button"
      onClick={onRemove}
      className="inline-flex min-h-8 max-w-60 cursor-pointer items-center gap-1.5 rounded-full border-2 border-action-press bg-action py-0.5 pr-2 pl-2.5 text-fine font-extrabold text-action-ink transition-[filter] duration-150 hover:brightness-105"
    >
      <span className="truncate">{label}</span>
      <CloseIcon width="12" height="12" />
      <span className="sr-only">{bs("remove")}</span>
    </button>
  );
}

export type { BrowseConfig, BrowseData };
