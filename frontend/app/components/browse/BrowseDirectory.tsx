"use client";

import { trapTab } from "@/lib/focus-trap";
import { BROWSE_LIST_ANCHOR, KEPT_QUERY_KEYS } from "@/lib/gallery-rules";
import { useUrlSearch } from "@/lib/use-url-search";
import { useLocale, useTranslations } from "next-intl";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { FoundCount } from "@/app/components/found";
import { useFoundMap, useFoundReady } from "@/app/components/found/found-store";
import { useStarMap, useStarTally } from "@/app/components/found/stars-store";
import { useCanTrack } from "@/app/components/account/tracking";
import { hourLabel } from "@/app/components/home/today";
import { useServerClock } from "@/app/components/server/server-clock";
import {
  Button,
  buttonClasses,
  iconButtonClasses,
  inputClasses,
  SECTION_CLASS,
  Select,
} from "@/app/components/ui";
import { HTML_LANG } from "@/i18n/locales";
import { cn } from "@/lib/cn";
import { UNFOUND_SEGMENTS } from "@/lib/entity-links";
import { useBrowseIndex } from "./browse-index";
import { useFinderData } from "./finder-index";
import { CookPanel } from "./CookPanel";
import { CookListAddAll } from "./CookListAddAll";
import { CookListBar } from "./CookListBar";
import { changeFinder, useFinder } from "@/app/components/tools/recipe-finder-store";
import { clearHeld } from "@/app/components/tools/RecipePicker";
import { hasHeld, narrowByHeld } from "@/lib/recipe-cook";
import { gradeShortfall, gradeWarning } from "@/lib/finder-quality";
import { shortKey } from "@/lib/profit";
import { RECIPE_MODES, heldIsUsed } from "@/lib/recipe-finder";
import { createSearchReporter } from "./search-report";
import { countSearch } from "@/lib/pulse";
import { NO_BREAK_SPACE } from "@/lib/size-text";
import { canShowMore, listPhase, listView, nextShownCount, needsFullList } from "./browse-view";
import { EveryChestOpened, IsletChestProgress } from "./IsletChestProgress";
import { useIsletChests } from "./use-islet-chests";
import { BrowseGrid, BrowseTable } from "./BrowseResults";
import { groupByTab } from "./browse-groups";
import { FacetPanel } from "./FacetPanel";
import { OmnidexBar } from "./OmnidexBar";
import { HoverPreview, LinkPreviewContext, useHoverPreview } from "./HoverPreview";
import { CloseIcon, FilterIcon, SearchIcon } from "./icons";
import { openSearch } from "@/app/components/search/events";
import { StarseaLine } from "./StarseaLine";
import { SwapContext, type SwapView } from "./swap-context";
import { ViewToggle } from "./ViewToggle";
import {
  barSelection,
  clearFacet,
  clearFilters,
  CHUNK,
  defaultState,
  panelFilterCount,
  nextSortForField,
  HOUR_NOW,
  parseState,
  pickCategory,
  pickTab,
  switchSide,
  canonicalSearch,
  serializeState,
  setHour,
  setView,
  toggleFacet,
  toggleFound,
  FOUND_LABEL,
} from "./state";
import type {
  BrowseCard,
  BrowseConfig,
  BrowseListing,
  BrowseState,
  FoundChoice,
  HourFilter,
} from "./types";

const ECHOED_QUERY_MAX = 40;

function echoedQuery(query: string): string {
  const text = query.trim();
  const letters = Array.from(text);
  return letters.length > ECHOED_QUERY_MAX ? `${letters.slice(0, ECHOED_QUERY_MAX).join("")}…` : text;
}

export interface BrowseDirectoryProps {
  listing: BrowseListing;
  indexUrl: string;
  title: string;
  intro: string;
  showcase?: ReactNode;
  jump?: ReactNode;
  below?: ReactNode;
  showcaseOnly?: boolean;
  cook?: { finderUrl: string; open: boolean };
  swap?: ReactNode;
}

const MODE_FACET = "type";
const URL_WRITE_DELAY = 250;
const LOAD_AHEAD = "3200px 0px";
const SETTLE_MS = 120;
const SETTLE_PX = 120;
const FEW_ENTRIES = 8;
const PHONE_FIRST = 24;

export function BrowseDirectory(props: BrowseDirectoryProps) {
  const search = useUrlSearch();
  return <BrowseView {...props} search={search} />;
}

function withKeptKeys(query: string): string {
  const params = new URLSearchParams(query);
  const current = new URLSearchParams(window.location.search);
  for (const key of KEPT_QUERY_KEYS) {
    const value = current.get(key);
    if (value) params.set(key, value);
  }
  return params.toString();
}

function writeUrl(query: string) {
  const { pathname, hash } = window.location;
  const kept = withKeptKeys(query);
  window.history.replaceState(null, "", `${pathname}${kept ? `?${kept}` : ""}${hash}`);
}

function BrowseView({
  listing,
  indexUrl,
  title,
  intro,
  showcase,
  jump,
  below,
  showcaseOnly = false,
  cook,
  swap,
  search,
}: BrowseDirectoryProps & { search: string }) {
  const { config } = listing;
  const bs = useTranslations("browse");
  const bh = useTranslations("browseHour");
  const plate = useTranslations("plate");
  const rf = useTranslations("recipeFinder");
  const locale = useLocale();
  const lang = HTML_LANG[locale];
  const uid = useId();
  const clockHour = useServerClock()?.hour ?? null;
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

  useEffect(() => {
    const canonical = canonicalSearch(search, config);
    if (canonical !== search) writeUrl(canonical);
  }, [search, config]);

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
      const address = withKeptKeys(query);
      setWritten((list) => (list.at(-1) === address ? list : [...list, address].slice(-12)));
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
  const starMap = useStarMap();
  const canTrack = useCanTrack();
  const tracking = canTrack && !UNFOUND_SEGMENTS.includes(config.segment);
  const { index, failed, request } = useBrowseIndex(indexUrl);
  const finder = useFinder();
  const side = cook ? state.facets[MODE_FACET] : undefined;
  const chipSide = side?.length === 1 ? RECIPE_MODES.find((mode) => mode === side[0]) : undefined;
  useEffect(() => {
    if (chipSide && chipSide !== finder.mode) changeFinder(() => ({ mode: chipSide }));
  }, [chipSide, finder.mode]);
  const anyHeld = cook !== undefined && Object.values(finder.held).some((qty) => qty > 0);
  const finderData = useFinderData(cook?.finderUrl ?? "");
  const requestFinder = finderData.request;
  const loadFinder = useCallback(() => {
    if (cook) requestFinder();
  }, [cook, requestFinder]);
  useEffect(() => {
    if (anyHeld) loadFinder();
  }, [anyHeld, loadFinder]);
  const needsIndex = needsFullList(listing, state, config, tracking || anyHeld || cook !== undefined);
  const swapped = swap !== undefined;
  const listHidden = showcaseOnly || swapped;
  const listed = useMemo(
    () => (swapped ? { ...defaultState(config), q: state.q } : state),
    [swapped, config, state],
  );
  const chestsLeft = config.chests === true && state.found === "no";
  const chests = useIsletChests(config.chests ? (listing.everything ?? index) : null, chestsLeft);
  const chestsSettled = config.chests ? chests.settled : undefined;
  const view = useMemo(
    () =>
      listView(
        listing,
        index,
        listed,
        config,
        lang,
        foundReady ? (chestsSettled ?? ((id) => id in foundMap)) : undefined,
        clockHour,
        (id) => starMap[id]?.level ?? 0,
        (id) => starMap[id]?.radiant ?? false,
      ),
    [listing, index, listed, config, lang, foundMap, foundReady, chestsSettled, clockHour, starMap],
  );
  const { everything, counts, total } = view;
  const picking =
    finderData.data !== null && hasHeld(finderData.data.ingredients, finder.held, finder.mode);
  const cooked = useMemo(
    () =>
      picking && finderData.data && everything
        ? narrowByHeld(view.items, finderData.data.recipes, finderData.data.ingredients, {
            mode: finder.mode,
            held: finder.held,
          })
        : null,
    [picking, finderData.data, everything, view.items, finder.mode, finder.held],
  );
  const onlyAmounts =
    cooked !== null &&
    cooked.items.length === 0 &&
    finderData.data !== null &&
    heldIsUsed(finderData.data.recipes, finder.held, finder.mode, new Map(finderData.data.ingredients.map((item) => [item.key, item])));
  const items = cooked ? cooked.items : view.items;
  const matches = cooked ? cooked.items.length : view.matches;
  const notes = useMemo(() => {
    if (!cooked || !finderData.data) return undefined;
    const known = new Map(finderData.data.ingredients.map((item) => [item.key, item]));
    const names = new Map(finderData.data.ingredients.map((item) => [item.key, item.name]));
    const recipes = new Map(finderData.data.recipes.map((recipe) => [recipe.key, recipe]));
    const gradeWord = (grade: number) => rf(grade === 3 ? "gradeStellar" : "gradeRare");
    const notes = new Map<string, string[]>();
    for (const [id, missing] of cooked.missing) {
      notes.set(
        id,
        missing.map(({ need }) => {
          const shortfall = gradeShortfall(need, finder.held, known);
          if (shortfall) {
            return rf("needsGrade", {
              grade: gradeWord(shortfall.grade),
              name: shortfall.slots.join(rf("either")),
              held: shortfall.held,
            });
          }
          return rf("missing", { name: need.options.map((key) => names.get(key) ?? key).join(rf("either")) });
        }),
      );
    }
    for (const item of cooked.items) {
      const recipe = recipes.get(shortKey(item.id));
      const warning = recipe && !notes.has(item.id) ? gradeWarning(recipe, finder.held, known) : null;
      if (warning) {
        notes.set(item.id, [
          rf("gradeHigher", {
            grade: gradeWord(warning.grade),
            held: warning.held,
            slot: warning.slots.join(rf("either")),
          }),
        ]);
      }
    }
    return notes;
  }, [cooked, finderData.data, finder.held, rf]);
  const phase = listPhase(needsIndex, everything, failed);
  const waiting = phase === "waiting";
  const reporter = useMemo(
    () => createSearchReporter((query, results) => countSearch(query, locale, results, false)),
    [locale],
  );
  useEffect(() => {
    reporter.update(state.q, phase === "ready" ? matches : null);
    return reporter.cancel;
  }, [reporter, state.q, matches, phase]);
  const shownIds = useMemo(() => items.map((item) => item.id), [items]);
  const allIds = useMemo(
    () => (everything ?? []).filter((item) => !item.variant).map((item) => item.id),
    [everything],
  );
  const starTally = useStarTally(allIds, foundMap);
  const showStarTally = tracking && config.segment === "gallery" && foundReady && starTally.found > 0;
  const stateKey = serializeState(state, config);
  useEffect(() => {
    if (needsIndex) request();
  }, [needsIndex, request, stateKey]);
  const [loaded, setLoaded] = useState({ key: stateKey, count: CHUNK });
  const [findAll, setFindAll] = useState(false);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const find = (event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "f";
      if (!find && event.key !== "F3") return;
      setFindAll(true);
      if (!everything) request();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [everything, request]);
  const count = findAll ? items.length : loaded.key === stateKey ? loaded.count : CHUNK;
  const visible = useMemo<BrowseCard[]>(() => items.slice(0, count), [items, count]);
  const available = items.length;
  const more = canShowMore(phase, count < matches);
  const findLoading = findAll && phase === "waiting";
  const showMore = useCallback(() => {
    if (!everything) request();
    const next = nextShownCount(everything !== null, count, available);
    if (next !== null) setLoaded({ key: stateKey, count: next });
  }, [everything, request, available, stateKey, count, setLoaded]);
  const listButton = cook !== undefined;
  const siteKeys = useMemo(
    () => (listButton && everything ? new Set(everything.map((item) => shortKey(item.id))) : null),
    [listButton, everything],
  );
  const needCookList = useCallback(() => {
    loadFinder();
    request();
  }, [loadFinder, request]);
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = sentinel.current;
    if (!node || !more) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let lastY = window.scrollY;
    const settle = () => {
      timer = undefined;
      const y = window.scrollY;
      const moving = Math.abs(y - lastY) > SETTLE_PX;
      lastY = y;
      if (moving) {
        timer = setTimeout(settle, SETTLE_MS);
        return;
      }
      if (node.getBoundingClientRect().top <= window.innerHeight) return;
      flushSync(showMore);
    };
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting) || timer !== undefined) return;
        lastY = window.scrollY;
        timer = setTimeout(settle, SETTLE_MS);
      },
      { rootMargin: LOAD_AHEAD },
    );
    observer.observe(node);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [more, showMore]);
  const sort = config.sorts.find((s) => s.key === state.sort) ?? config.sorts[0];
  const compact = total < FEW_ENTRIES && !state.q.trim();
  const canFilter =
    !swapped &&
    !compact &&
    (config.facets.length > 0 ||
      Boolean(config.hourFilter) ||
      tracking);
  const empty = matches === 0;
  const filterCount = panelFilterCount(state, config);
  const filtered = !swapped && (state.q.trim() !== "" || filterCount > 0);
  const clearable = filtered || (!swapped && chestsLeft);
  const narrowed = matches !== total;
  const plain = (chunks: ReactNode) => chunks;
  const countText = narrowed
    ? bs.rich("countSome", {
        shown: matches,
        total,
        noun: config.noun,
        n: plain,
      })
    : bs.rich("countAll", { total, noun: config.noun, n: plain });

  const intent = listing.everything === null ? request : undefined;
  const { active, handlersFor, linkHandlersFor } = useHoverPreview({ previewItems: true });

  const sheet = useRef<HTMLDialogElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);

  const onToggle = (facet: string, value: string) => commit(toggleFacet(state, facet, value));
  const onFound = (value: FoundChoice) => commit(toggleFound(state, value));
  const swapView = useMemo<SwapView>(
    () => ({
      ids: items.map((item) => item.id),
      onlyFound: state.found === "yes",
      setOnlyFound: (on) => commit({ ...state, found: on ? "yes" : "all" }),
      clearQuery: () => commit({ ...state, q: "" }),
    }),
    [items, state, commit],
  );
  const onHour = (hour: HourFilter) => commit(setHour(state, hour));
  const onClearFacet = (facet: string) => commit(clearFacet(state, facet));
  const onClearAll = () => commit(clearFilters(state));
  const onClearCook = () =>
    finderData.data
      ? clearHeld(finderData.data.ingredients, finder.mode)
      : changeFinder(() => ({ held: {} }));
  const bar = config.bar;
  const selection = barSelection(state, config);
  const byTab = (bar !== undefined || config.groups !== undefined) && (state.grouped || state.sort === config.sorts[0]?.key);
  const groups = useMemo(
    () => (byTab ? groupByTab(visible, config, counts) : null),
    [byTab, visible, config, counts],
  );
  const [phoneOpen, setPhoneOpen] = useState<string | null>(null);
  const phoneLimit = bar && phoneOpen !== stateKey ? PHONE_FIRST : null;
  const phoneMore = phoneLimit !== null && visible.length > phoneLimit;
  const groupStarts = useMemo(
    () => (groups ?? []).map((_, at, all) => all.slice(0, at).reduce((sum, group) => sum + group.items.length, 0)),
    [groups],
  );
  const onSortField = (field: string) => {
    const next = nextSortForField(config, state.sort, field);
    if (next) commit({ ...state, sort: next });
  };

  const onOnlyLeft = (on: boolean) => commit({ ...state, found: on ? "no" : "all" });
  const chestProgress = config.chests && (
    <IsletChestProgress list={chests} onlyLeft={chestsLeft} onOnlyLeft={onOnlyLeft} />
  );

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
      onClearAll={onClearAll}
      filtered={clearable && !empty}
      layout={layout}
      idPrefix={`${uid}${layout}`}
    />
  );

  return (
    <>
      <div className={cn("band-night", SECTION_CLASS[config.segment])}>
        <div className="container-page pb-6 pt-4 sm:pt-6 sm:pb-8">
          <div className="grid gap-x-10 gap-y-3 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,32.5rem)] lg:items-end">
            <header className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <h1>{title}</h1>
                <p role="status" className="flex max-w-full shrink-0 flex-wrap items-center gap-x-3 gap-y-1 text-small font-semibold text-muted">
                  <span>{countText}</span>
                  {findLoading && <span className="sr-only">{bs("findLoading")}</span>}
                  {tracking && (
                    <span>
                      <FoundCount ids={shownIds} /> {plate("foundLabel")}
                    </span>
                  )}
                  {showStarTally && (
                    <span className="tabular-nums">
                      {plate("threeStarsTally", { count: starTally.threeStars, found: starTally.found })}
                    </span>
                  )}
                  {showStarTally && (
                    <span className="tabular-nums">{plate("radiantTally", { count: starTally.radiant })}</span>
                  )}
                </p>
              </div>
              <p className="mt-2 max-w-measure text-small text-muted max-sm:sr-only sm:text-base">{intro}</p>
            </header>
            {!showcaseOnly && !compact && (
              <div onFocusCapture={intent} onPointerDownCapture={intent} className="on-sheet relative min-w-0 rounded-ctl">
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
                    state.q ? "pr-11" : "pr-3",
                    "pl-10 [&::-webkit-search-cancel-button]:appearance-none",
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
                    className="absolute top-1/2 right-0 inline-flex size-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-ctl text-ink hover:bg-peach"
                  >
                    <CloseIcon />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
      {jump}
      <div className={cn("container-page flex flex-col gap-4 py-5 sm:py-6", SECTION_CLASS[config.segment])}>
        {swapped ? (
          <SwapContext value={swapView}>
            <div id={BROWSE_LIST_ANCHOR} className="scroll-mt-28">
              {swap}
            </div>
          </SwapContext>
        ) : (
          showcase
        )}

        {cook && !listHidden && !compact && (
          <CookPanel
            data={finderData.data}
            failed={finderData.failed}
            openByDefault={cook.open}
            picked={picking || (anyHeld && finderData.data === null)}
            summary={cooked ? { ready: cooked.ready, almost: cooked.almost } : null}
            onMode={(mode) => commit(switchSide(state, MODE_FACET, mode, everything))}
            onClear={onClearCook}
            onRetry={finderData.request}
            onOpen={loadFinder}
          />
        )}

        {listHidden ? null : compact ? (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {chestProgress}
            <ViewToggle
              view={state.view}
              line={config.layout === "line"}
              onChange={(view) => commit(setView(state, view))}
            />
          </div>
        ) : (
        <div
          onFocusCapture={intent}
          onPointerDownCapture={intent}
          className={cn("flex items-center gap-2 lg:justify-end", config.chests && "flex-wrap")}
        >
          {chestProgress}
          <div className="contents">
            {canFilter && (
            <button
              type="button"
              onClick={() => sheet.current?.showModal()}
              className={cn(buttonClasses({ variant: "secondary" }), "min-w-0 flex-1 lg:hidden")}
            >
              <FilterIcon />
              {bs("filters")}
              {filterCount > 0 && (
                <span className="inline-flex min-w-5 justify-center rounded-tag bg-action px-1.5 text-fine leading-5 font-extrabold text-action-ink tabular-nums">
                  {filterCount}
                </span>
              )}
            </button>
            )}

            <label className="flex min-w-0 items-center gap-2 max-lg:hidden">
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
          <ViewToggle
            view={state.view}
            line={config.layout === "line"}
            onChange={(view) => commit(setView(state, view))}
          />
        </div>
        )}

        {bar && !swapped && !compact && (
          <div onFocusCapture={intent} onPointerDownCapture={intent} className="min-w-0">
            <OmnidexBar
              config={config}
              bar={bar}
              category={selection.category}
              tabs={selection.tabs}
              counts={counts}
              onCategory={(category) => commit(pickCategory(state, config, category))}
              onTab={(tab) => commit(pickTab(state, config, tab))}
            />
          </div>
        )}

        {canFilter && (
          <section
            aria-label={bs("filtersTitle")}
            onFocusCapture={intent}
            onPointerDownCapture={intent}
            className="panel hidden lg:block"
          >
            {facetPanel("band")}
          </section>
        )}

        {filtered && (
          <ul
            aria-label={bs("activeFilters")}
            className={cn("flex flex-wrap items-center gap-1.5", !state.q.trim() && "lg:hidden")}
          >
            {state.q.trim() && (
              <li>
                <ActiveChip
                  label={`${bs("searchChip")}: ${state.q.trim()}`}
                  onRemove={() => commit({ ...state, q: "" })}
                />
              </li>
            )}
            {config.facets.filter((facet) => !facet.bar).flatMap((facet) =>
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
            {state.found !== "all" && !config.chests && (
              <li className="lg:hidden">
                <ActiveChip
                  label={bs(FOUND_LABEL[state.found])}
                  onRemove={() => commit({ ...state, found: "all" })}
                />
              </li>
            )}
            {!empty && (
              <li className="lg:hidden">
                <Button variant="quiet" size="sm" onClick={onClearAll}>
                  {bs("clearAll")}
                </Button>
              </li>
            )}
          </ul>
        )}

        {phase === "failed" && !swapped && (
          <div role="alert" className="panel flex flex-wrap items-center gap-x-4 gap-y-2">
            <p className="min-w-0 flex-1 basis-56 font-bold">{bs("loadFailed")}</p>
            <Button variant="secondary" size="sm" onClick={request}>
              {bs("tryAgain")}
            </Button>
          </div>
        )}

        {listHidden ? null : empty && chestsLeft && !filtered && chests.everyChest ? (
          <EveryChestOpened onShowAll={() => onOnlyLeft(false)} />
        ) : empty ? (
          <div className="panel flex flex-col items-start gap-2 py-6">
            <h2 className="text-subhead">{bs("emptyTitle")}</h2>
            <p>{cooked ? rf(onlyAmounts ? "cook.noneAmount" : "cook.noneBody") : bs("emptyBody")}</p>
            <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2">
              {clearable && (
                <Button variant="primary" onClick={onClearAll}>
                  {bs("clearAll")}
                </Button>
              )}
              {cooked && (
                <Button variant={clearable ? "secondary" : "primary"} onClick={onClearCook}>
                  {rf("clearIngredients")}
                </Button>
              )}
              {state.q.trim() && (
                <button
                  type="button"
                  onClick={() => openSearch({ seed: state.q.trim() })}
                  className="link inline-flex min-h-11 min-w-0 max-w-full cursor-pointer items-center text-left font-extrabold [overflow-wrap:anywhere]"
                >
                  {bs("searchWiki", { q: echoedQuery(state.q) })}
                </button>
              )}
            </div>
          </div>
        ) : (
          <div
            id={BROWSE_LIST_ANCHOR}
            aria-busy={waiting}
            className={cn("flex scroll-mt-20 flex-col transition-opacity", groups ? "gap-14" : "gap-4", waiting && "opacity-60 noscript:opacity-100")}
          >
            {listButton && <CookListAddAll items={items} count={matches} ready={everything !== null} found={state.found} />}
            <LinkPreviewContext value={linkHandlersFor}>
              {groups ? (
                groups.map((group, at) => (
                  <section
                    key={group.tab}
                    aria-labelledby={`${uid}-group-${group.tab}`}
                    {...(phoneLimit !== null && groupStarts[at] >= phoneLimit ? { "data-phone-hidden": "" } : {})}
                    className="flex flex-col gap-2.5"
                  >
                    <h2 id={`${uid}-group-${group.tab}`} className="text-subhead text-balance">
                      {group.label.replace(" - ", `${NO_BREAK_SPACE}- `)}
                      {NO_BREAK_SPACE}
                      <span className="text-small font-bold text-muted tabular-nums">{group.count}</span>
                    </h2>
                    {state.view === "list" ? (
                      <BrowseTable
                        items={group.items}
                        config={config}
                        handlersFor={handlersFor}
                        sort={sort}
                        onSort={onSortField}
                        notes={notes}
                        phoneFrom={phoneLimit === null ? undefined : phoneLimit - groupStarts[at]}
                        listButton={listButton}
                      />
                    ) : (
                      <BrowseGrid
                        items={group.items}
                        config={config}
                        handlersFor={handlersFor}
                        notes={notes}
                        phoneFrom={phoneLimit === null ? undefined : phoneLimit - groupStarts[at]}
                        listButton={listButton}
                      />
                    )}
                  </section>
                ))
              ) : state.view === "list" ? (
                <BrowseTable
                  items={visible}
                  config={config}
                  handlersFor={handlersFor}
                  sort={sort}
                  onSort={onSortField}
                  notes={notes}
                  phoneFrom={phoneLimit ?? undefined}
                  listButton={listButton}
                />
              ) : config.layout === "line" ? (
                <StarseaLine items={visible} config={config} handlersFor={handlersFor} />
              ) : (
                <BrowseGrid
                  items={visible}
                  config={config}
                  handlersFor={handlersFor}
                  notes={notes}
                  phoneFrom={phoneLimit ?? undefined}
                  listButton={listButton}
                />
              )}
              {phoneMore && (
                <div data-phone-more className="flex justify-center pt-1 sm:hidden">
                  <Button variant="secondary" onClick={() => setPhoneOpen(stateKey)}>
                    {bs("showPhoneMore", { count: visible.length - PHONE_FIRST })}
                  </Button>
                </div>
              )}
              {phoneMore && (
                <noscript>
                  <style>{"[data-phone-hidden]{display:revert!important}[data-phone-more]{display:none!important}"}</style>
                </noscript>
              )}
              {more && (
                <div ref={sentinel} className={cn("flex justify-center pt-1", phoneMore && "max-sm:hidden")}>
                  <Button variant="secondary" onClick={showMore}>
                    {bs("showMore", { count: matches - count })}
                  </Button>
                </div>
              )}
            </LinkPreviewContext>
          </div>
        )}

        {below}
      </div>

      <dialog
        ref={sheet}
        aria-labelledby={`${uid}sheet-title`}
        onKeyDown={(event) => trapTab(event, sheet.current)}
        onFocusCapture={intent}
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
          <label className="mb-4 flex items-center justify-between gap-3 text-small font-bold">
            {bs("sortLabel")}
            <Select value={state.sort} onChange={(event) => commit({ ...state, sort: event.target.value })}>
              {config.sorts.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.label}
                </option>
              ))}
            </Select>
          </label>
          {facetPanel("sheet")}
        </div>
        <div className="flex items-center gap-2 border-t-2 border-panel px-4 pt-3 pb-4">
          <Button variant="quiet" onClick={onClearAll} disabled={!clearable}>
            {bs("clearAll")}
          </Button>
          <Button className="flex-1" onClick={() => sheet.current?.close()}>
            {bs("showResults")}
            <span className="tabular-nums">{matches}</span>
          </Button>
        </div>
      </dialog>

      <HoverPreview active={active} config={config} />
      {listButton && (
        <CookListBar
          data={finderData.data}
          siteKeys={siteKeys}
          failed={finderData.failed}
          onRetry={finderData.request}
          onNeed={needCookList}
        />
      )}
    </>
  );
}

function ActiveChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  const bs = useTranslations("browse");
  return (
    <button
      type="button"
      onClick={onRemove}
      className="inline-flex min-h-8 max-w-60 cursor-pointer items-center gap-1.5 rounded-ctl bg-pick py-0.5 pr-2 pl-2.5 text-fine font-bold text-pick-ink transition-colors duration-150 hover:bg-muted"
    >
      <span className="truncate">{label}</span>
      <CloseIcon width="12" height="12" />
      <span className="sr-only">{bs("remove")}</span>
    </button>
  );
}

export type { BrowseConfig, BrowseListing };
