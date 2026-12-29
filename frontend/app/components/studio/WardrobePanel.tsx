"use client";

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Search, X } from "lucide-react";
import { buttonClasses } from "@/app/components/ui";
import { isOptional, knownPicks, type CharacterPiece, type CharacterSet } from "@/lib/character";
import { cn } from "@/lib/cn";
import { slotsOfCategory, visibleCategories, type StudioCategory } from "@/lib/studio-categories";
import { searchEntries, type SearchEntry } from "@/lib/studio-search";
import { matchingSet, wearsExactly } from "@/lib/studio-state";
import { ColorPanel, SkinCards } from "./AppearancePanel";
import { CategoryIcon } from "./CategoryIcons";
import { CardGrid, NoneCard, PieceCard } from "./PieceCards";
import { RovingTabs, type TabItem } from "./RovingTabs";
import { SetCard } from "./SetGrid";
import {
  pieceEnglish,
  useStudio,
  useStudioNames,
  type AppearanceTab,
} from "./studio-context";

const PAGE = 24;
const SETS_GROUP = "sets";
const COUNT_PAUSE = 700;
const BLUR_GRACE = 300;
const STYLE_TABS = ["hair", "eyes", "eyebrows"] as const;
const COLOR_TARGETS = { hair: ["hair_color"], eyes: ["eye_color"] } as const;
const APPEARANCE_LABEL: Record<AppearanceTab, "appearance.hairstyle" | "appearance.eyes" | "appearance.brows" | "appearance.skin"> = {
  hair: "appearance.hairstyle",
  eyes: "appearance.eyes",
  eyebrows: "appearance.brows",
  skin: "appearance.skin",
};

interface Entry extends SearchEntry {
  set?: CharacterSet;
  piece?: CharacterPiece;
}

function categoryTab(selected: boolean): string {
  return cn(
    "relative inline-flex h-12 min-w-16 flex-[1_0_auto] cursor-pointer flex-col items-center justify-center rounded-ctl px-2 text-micro font-extrabold whitespace-nowrap transition-colors duration-150 focus-visible:outline-offset-[-2px]",
    selected ? "bg-pick text-pick-ink" : "text-ink hover:bg-paper",
  );
}

function subTab(selected: boolean): string {
  return cn(
    "inline-flex min-h-11 flex-none cursor-pointer items-center gap-2 rounded-ctl border-2 px-3.5 text-small font-extrabold whitespace-nowrap transition-colors duration-150 focus-visible:outline-offset-1",
    selected
      ? "border-pick bg-pick text-pick-ink"
      : "border-line bg-chip text-ink hover:border-line-strong",
  );
}

const SUBTABS = "studio-bleed flex gap-1.5 overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

function Paged<T>({
  items,
  render,
  resetKey,
  lead,
  label,
  narrow,
}: {
  items: readonly T[];
  render: (item: T) => ReactNode;
  resetKey: string;
  lead?: ReactNode;
  label?: string;
  narrow?: boolean;
}) {
  const t = useStudioNames().t;
  const [state, setState] = useState({ key: resetKey, limit: PAGE });
  const limit = state.key === resetKey ? state.limit : PAGE;
  const rest = items.length - limit;
  return (
    <>
      <CardGrid key={resetKey} label={label} narrow={narrow}>
        {lead}
        {items.slice(0, limit).map(render)}
      </CardGrid>
      {rest > 0 && (
        <button
          type="button"
          onClick={() => setState({ key: resetKey, limit: limit + PAGE * 2 })}
          className="mx-auto mt-3 flex min-h-11 cursor-pointer items-center rounded-ctl border border-line-strong bg-chip px-5 font-display text-small font-extrabold text-ink transition-colors duration-150 hover:border-line-strong"
        >
          {t("showMore", { count: Math.min(rest, PAGE * 2) })}
        </button>
      )}
    </>
  );
}

export function NoResults({ query, onClear }: { query: string; onClear: () => void }) {
  const { t } = useStudioNames();
  return (
    <div className="flex flex-col items-center gap-3 rounded-tile border-2 border-dashed border-rule-strong px-4 py-5 text-center text-small">
      <p className="max-w-full font-bold break-words">{t("search.none", { query: query.trim() })}</p>
      <button type="button" onClick={onClear} className={buttonClasses({ variant: "secondary", size: "compact" })}>
        {t("search.clear")}
      </button>
    </div>
  );
}

export function WardrobePanel({
  tab: requestedTab,
  onTab,
  onSearching,
}: {
  tab: StudioCategory;
  onTab: (tab: StudioCategory) => void;
  onSearching: (searching: boolean) => void;
}) {
  const { manifest, wardrobe, sets, state, policy, announce } = useStudio();
  const uid = useId();
  const ids = {
    tab: `${uid}tab`,
    wardrobe: `${uid}wardrobe`,
    slot: `${uid}slot`,
    slotPanel: `${uid}slot-panel`,
    look: `${uid}look`,
    lookPanel: `${uid}look-panel`,
  };
  const { t, locale, slotLabel, pieceLabel, setLabel } = useStudioNames();
  const [query, setQuery] = useState("");
  const [slot, setSlot] = useState("");
  const [sub, setSub] = useState<AppearanceTab>("hair");
  const tabsRow = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const blurTimer = useRef(0);

  const picks = useMemo(() => knownPicks(manifest, state.look.pieces), [manifest, state.look.pieces]);
  const wornIds = useMemo(() => new Set(Object.values(picks)), [picks]);
  const bySlot = useMemo(() => {
    const groups = new Map<string, CharacterPiece[]>();
    for (const piece of Object.values(manifest.pieces)) {
      if (piece.starter) continue;
      groups.set(piece.slot, [...(groups.get(piece.slot) ?? []), piece]);
    }
    return groups;
  }, [manifest]);

  const entries = useMemo(() => {
    const list: Entry[] = manifest.sets.map((set, order) => ({
      key: `set:${set.slug}`,
      kind: "set",
      group: SETS_GROUP,
      id: null,
      name: setLabel(set),
      names: [setLabel(set), sets[set.slug]?.eng, ...Object.values(set.name)].filter(
        (name): name is string => Boolean(name),
      ),
      order,
      set,
    }));
    let order = 0;
    for (const slotEntry of manifest.slots) {
      for (const piece of bySlot.get(slotEntry.id) ?? []) {
        list.push({
          key: `piece:${piece.id}`,
          kind: "piece",
          group: piece.slot,
          id: piece.id,
          name: pieceLabel(piece),
          names: [pieceLabel(piece), ...pieceEnglish(piece, wardrobe)],
          order: order++,
          piece,
        });
      }
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manifest, bySlot, wardrobe, sets, locale]);

  const isWorn = (entry: Entry) =>
    entry.set ? wearsExactly(manifest, state.look, entry.set) : entry.piece ? wornIds.has(entry.piece.id) : false;

  const categories = useMemo(
    () => visibleCategories(manifest, { appearance: policy.appearance }),
    [manifest, policy],
  );
  const tab = categories.includes(requestedTab) ? requestedTab : (categories[0] ?? "sets");
  const categoryLabel = (id: StudioCategory) => (id === "headwear" ? t("slots.hat") : t(`categories.${id}`));
  const wearsIn = (id: StudioCategory) =>
    id === "sets"
      ? matchingSet(manifest, state.look) !== null
      : slotsOfCategory(manifest, id).some((slotId) => slotId in picks);

  const categorySlots = tab === "sets" || tab === "appearance"
    ? []
    : slotsOfCategory(manifest, tab).filter((id) => (bySlot.get(id)?.length ?? 0) > 0);
  const activeSlot = categorySlots.find((id) => id === slot) ?? categorySlots[0];
  const appearanceTabs: TabItem<AppearanceTab>[] = [
    ...STYLE_TABS.filter((id) => (bySlot.get(id)?.length ?? 0) > 0).map((id) => ({
      id,
      label: t(APPEARANCE_LABEL[id]),
    })),
    ...(manifest.skins.length > 0 ? [{ id: "skin" as const, label: t(APPEARANCE_LABEL.skin) }] : []),
  ];
  const activeSub = appearanceTabs.find((entry) => entry.id === sub)?.id ?? appearanceTabs[0]?.id ?? "hair";
  const styleName = (id: string): string => {
    const shown = manifest.pieces[String(picks[id] ?? manifest.defaults[id])];
    return shown ? pieceLabel(shown) : t("none");
  };

  const searching = query.trim().length > 0;
  const found = useMemo(
    () => (searching ? searchEntries(query, entries, [SETS_GROUP, ...manifest.slots.map((entry) => entry.id)]) : null),
    [searching, query, entries, manifest.slots],
  );
  const total = found?.total ?? null;

  useEffect(() => {
    if (total === null) return;
    const timer = window.setTimeout(() => announce(t("search.results", { count: total })), COUNT_PAUSE);
    return () => window.clearTimeout(timer);
  }, [query, total, announce, t]);

  const view = `${tab}:${activeSlot ?? ""}:${activeSub}:${query}`;
  const shownView = useRef(view);
  const toFirstCard = () => {
    if (scroller.current) scroller.current.scrollTop = 0;
    const top = panel.current?.getBoundingClientRect().top ?? 0;
    const pinned = tabsRow.current;
    const stage = pinned?.previousElementSibling;
    const edge = pinned?.offsetHeight ? pinned.getBoundingClientRect().bottom : (stage?.getBoundingClientRect().bottom ?? 0);
    if (pinned && getComputedStyle(pinned).position === "sticky" && top < edge - 1) {
      window.scrollBy({ top: top - edge, behavior: "instant" });
    }
  };
  useEffect(() => {
    if (shownView.current === view) return;
    shownView.current = view;
    toFirstCard();
  }, [view]);

  useEffect(() => () => window.clearTimeout(blurTimer.current), []);
  const startSearch = () => {
    window.clearTimeout(blurTimer.current);
    onSearching(true);
    window.requestAnimationFrame(() => window.requestAnimationFrame(toFirstCard));
  };
  const endSearch = () => {
    window.clearTimeout(blurTimer.current);
    blurTimer.current = window.setTimeout(() => onSearching(false), BLUR_GRACE);
  };
  const clearSearch = () => {
    setQuery("");
    field.current?.focus({ preventScroll: true });
  };

  const renderEntry = (entry: Entry) =>
    entry.set ? (
      <SetCard key={entry.key} set={entry.set} worn={isWorn(entry)} />
    ) : entry.piece ? (
      <PieceCard key={entry.key} piece={entry.piece} worn={isWorn(entry)} />
    ) : null;

  const slotGrid = (slotId: string) => (
    <Paged
      items={entries.filter((entry) => entry.piece?.slot === slotId)}
      render={renderEntry}
      resetKey={slotId}
      label={slotLabel(slotId)}
      lead={isOptional(manifest, slotId) ? <NoneCard key="none" slot={slotId} empty={!(slotId in picks)} /> : null}
      narrow={tab === "appearance"}
    />
  );

  let body: ReactNode;
  if (found) {
    body =
      found.total === 0 ? (
        <NoResults query={query} onClear={clearSearch} />
      ) : (
        found.groups.map((group) => {
          const label = group.group === SETS_GROUP ? t("search.sets") : slotLabel(group.group);
          return (
            <section key={group.group} className="mb-4">
              <h3 className="mb-1.5 flex items-baseline gap-2 text-small font-extrabold">
                {label}
                <span className="text-fine font-bold text-muted tabular-nums">{group.entries.length}</span>
              </h3>
              <Paged items={group.entries} render={renderEntry} resetKey={`${query}:${group.group}`} label={label} />
            </section>
          );
        })
      );
  } else if (tab === "sets") {
    body = (
      <Paged
        items={entries.filter((entry) => entry.set)}
        render={renderEntry}
        resetKey="sets"
        label={t("categories.sets")}
      />
    );
  } else if (tab === "appearance" && appearanceTabs.length > 0) {
    const targets = activeSub === "hair" || activeSub === "eyes" ? COLOR_TARGETS[activeSub] : null;
    body = (
      <div className="flex flex-col gap-2 md:gap-3">
        <RovingTabs
          items={appearanceTabs}
          value={activeSub}
          onChange={setSub}
          label={t("categories.appearance")}
          idPrefix={ids.look}
          panelId={ids.lookPanel}
          className={SUBTABS}
          tabClassName={subTab}
        />
        <div id={ids.lookPanel} role="tabpanel" aria-labelledby={`${ids.look}-${activeSub}`} className="min-w-0">
          {activeSub === "skin" ? (
            <SkinCards />
          ) : (
            <div className={cn("flex flex-col gap-3", targets && "md:grid md:grid-cols-[minmax(0,1fr)_12rem] md:items-start md:gap-4")}>
              {targets && <ColorPanel name={styleName(activeSub)} targets={targets} />}
              <div className="min-w-0">{slotGrid(activeSub)}</div>
            </div>
          )}
        </div>
      </div>
    );
  } else if (activeSlot) {
    body =
      categorySlots.length === 1 ? (
        slotGrid(activeSlot)
      ) : (
        <div className="flex flex-col gap-2">
          <RovingTabs
            items={categorySlots.map((id) => ({
              id,
              label: slotLabel(id),
              count: bySlot.get(id)?.length,
              dot: id in picks ? t("a11y.wearingHere") : undefined,
            }))}
            value={activeSlot}
            onChange={setSlot}
            label={categoryLabel(tab)}
            idPrefix={ids.slot}
            panelId={ids.slotPanel}
            className={SUBTABS}
            tabClassName={subTab}
          />
          <div id={ids.slotPanel} role="tabpanel" aria-labelledby={`${ids.slot}-${activeSlot}`} className="min-w-0">
            {slotGrid(activeSlot)}
          </div>
        </div>
      );
  } else {
    body = <p className="rounded-tile border-2 border-dashed border-rule-strong px-4 py-6 text-center text-small text-muted">{t("emptyCategory")}</p>;
  }

  return (
    <>
      <div ref={tabsRow} className="studio-tabs">
        <RovingTabs
          items={categories.map((id) => ({
            id,
            label: (
              <>
                <CategoryIcon category={id} />
                <span>{categoryLabel(id)}</span>
              </>
            ),
            dot: wearsIn(id) ? t("a11y.wearingHere") : undefined,
          }))}
          value={tab}
          onChange={(next) => {
            setQuery("");
            onTab(next);
          }}
          label={t("categories.label")}
          idPrefix={ids.tab}
          panelId={ids.wardrobe}
          className="studio-bleed flex h-full items-center gap-0.5 overflow-x-auto [scrollbar-width:none] lg:rounded-ctl lg:border-2 lg:border-line lg:bg-panel lg:px-0.5 [&::-webkit-scrollbar]:hidden"
          tabClassName={categoryTab}
          labelClassName="flex flex-col items-center"
          dotClassName="absolute top-1 right-[calc(50%-1.25rem)]"
        />
      </div>
      <div
        ref={panel}
        id={ids.wardrobe}
        role="tabpanel"
        aria-labelledby={`${ids.tab}-${tab}`}
        className="studio-panel"
      >
        <label className="relative block min-w-0 flex-none">
          <span className="sr-only">{t("search.label")}</span>
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-[1.125rem] -translate-y-1/2 text-muted" strokeWidth={2.5} />
          <input
            ref={field}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onFocus={startSearch}
            onBlur={endSearch}
            placeholder={t("search.placeholder")}
            enterKeyHint="search"
            className="h-11 w-full min-w-0 rounded-ctl border border-line-strong bg-paper pr-12 pl-10 text-base text-ink transition-colors duration-150 placeholder:text-muted hover:border-line-strong lg:text-small [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              aria-label={t("search.clear")}
              onClick={clearSearch}
              className="absolute top-0 right-0 grid size-11 cursor-pointer place-items-center rounded-ctl text-muted hover:text-ink"
            >
              <X aria-hidden className="size-4" strokeWidth={2.75} />
            </button>
          )}
        </label>
        <div ref={scroller} className="studio-scroller">
          {body}
        </div>
      </div>
    </>
  );
}
