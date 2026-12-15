"use client";

import { useId, useMemo, useState, type ReactNode, type RefObject } from "react";
import { ArrowDownUp, Search, X } from "lucide-react";
import { Select } from "@/app/components/ui";
import { isOptional, knownPicks, type CharacterPiece, type CharacterSet, type LookColor } from "@/lib/character";
import { cn } from "@/lib/cn";
import { wearsExactly } from "@/lib/studio-state";
import {
  searchEntries,
  sortEntries,
  STUDIO_SORTS,
  type SearchEntry,
  type StudioSort,
} from "@/lib/studio-search";
import { SwatchCards } from "./AppearancePanel";
import { CardGrid, NoneCard, PieceCard, type CardSize } from "./PieceCards";
import { RovingTabs, type TabItem } from "./RovingTabs";
import { SetCard } from "./SetGrid";
import {
  pieceEnglish,
  useStudio,
  useStudioNames,
  type AppearanceTab,
  type StudioTab,
} from "./studio-context";
import { useNarrow } from "./studio-ui";

const PAGE = 24;
const SETS_GROUP = "sets";
const LOOK_SLOTS = ["hair", "eyes", "eyebrows"] as const;
const COLOR_TABS: Partial<Record<AppearanceTab, LookColor>> = {
  skin: "skin",
  hair_color: "hair_color",
  eye_color: "eye_color",
};

interface Entry extends SearchEntry {
  set?: CharacterSet;
  piece?: CharacterPiece;
}

function segment(selected: boolean): string {
  return cn(
    "inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 font-display text-small font-extrabold whitespace-nowrap transition-colors duration-150",
    selected ? "bg-action text-action-ink" : "text-ink hover:bg-paper",
  );
}

const RAIL_LABEL = "min-w-0 truncate lg:line-clamp-2 lg:leading-tight lg:whitespace-normal lg:[overflow-wrap:anywhere]";
const RAIL =
  "-mx-3.5 flex gap-1.5 overflow-x-auto px-3.5 py-1 [scrollbar-width:none] sm:-mx-[1.625rem] sm:px-[1.625rem] md:-mx-1 md:px-1 md:pt-0 md:pb-1 lg:sticky lg:top-0 lg:z-10 lg:mx-0 lg:flex-col lg:self-start lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden";

function railTab(selected: boolean): string {
  return cn(
    "inline-flex min-h-11 flex-none cursor-pointer items-center gap-2 rounded-full border-2 px-3.5 text-small font-extrabold whitespace-nowrap transition-colors duration-150 focus-visible:outline-offset-1 lg:w-full lg:rounded-ctl lg:px-3 lg:py-1.5 lg:text-left",
    selected
      ? "border-action-press bg-action text-action-ink"
      : "border-line bg-chip text-ink hover:border-line-strong",
  );
}

function Paged<T>({
  items,
  render,
  resetKey,
  lead,
  row,
  size,
  label,
}: {
  items: readonly T[];
  render: (item: T) => ReactNode;
  resetKey: string;
  lead?: ReactNode;
  row: boolean;
  size?: CardSize;
  label?: string;
}) {
  const t = useStudioNames().t;
  const [state, setState] = useState({ key: resetKey, limit: PAGE });
  const limit = row ? items.length : state.key === resetKey ? state.limit : PAGE;
  const rest = items.length - limit;
  return (
    <>
      <CardGrid row={row} size={size} label={label}>
        {lead}
        {items.slice(0, limit).map(render)}
      </CardGrid>
      {rest > 0 && (
        <button
          type="button"
          onClick={() => setState({ key: resetKey, limit: limit + PAGE * 2 })}
          className="mx-auto mt-3 inline-flex min-h-11 cursor-pointer items-center rounded-full border-2 border-line bg-chip px-5 font-display text-small font-extrabold text-ink transition-colors duration-150 hover:border-line-strong"
        >
          {t("showMore", { count: Math.min(rest, PAGE * 2) })}
        </button>
      )}
    </>
  );
}

function CountLabel({ children, hidden = false }: { children: ReactNode; hidden?: boolean }) {
  return <p className={cn("mb-2 text-fine font-bold text-muted tabular-nums", hidden && "sr-only")}>{children}</p>;
}

export function WardrobePanel({
  tab,
  onTab,
  slot,
  onSlot,
  sub,
  onSub,
  panelRef,
  className,
}: {
  tab: StudioTab;
  onTab: (tab: StudioTab) => void;
  slot: string;
  onSlot: (slot: string) => void;
  sub: AppearanceTab;
  onSub: (sub: AppearanceTab) => void;
  panelRef?: RefObject<HTMLDivElement | null>;
  className?: string;
}) {
  const { manifest, wardrobe, sets, state } = useStudio();
  const uid = useId();
  const ids = {
    tab: `${uid}tab`,
    wardrobe: `${uid}wardrobe`,
    slot: `${uid}slot`,
    slotPanel: `${uid}slot-panel`,
    look: `${uid}look`,
    lookPanel: `${uid}look-panel`,
  };
  const row = useNarrow();
  const { t, locale, slotLabel, pieceLabel, setLabel } = useStudioNames();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<StudioSort>("game");

  const picks = useMemo(() => knownPicks(manifest, state.look.pieces), [manifest, state.look.pieces]);
  const wornIds = useMemo(() => new Set(Object.values(picks)), [picks]);
  const bySlot = useMemo(() => {
    const groups = new Map<string, CharacterPiece[]>();
    for (const piece of Object.values(manifest.pieces)) {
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
  const sorted = (list: Entry[]) => sortEntries(list, sort, locale, isWorn);

  const clothingSlots = manifest.slots.filter(
    (entry) => !entry.bodyLook && (bySlot.get(entry.id)?.length ?? 0) > 0,
  );
  const activeSlot = clothingSlots.find((entry) => entry.id === slot) ?? clothingSlots[0];
  const lookTabs: TabItem<AppearanceTab>[] = [
    ...LOOK_SLOTS.filter((id) => (bySlot.get(id)?.length ?? 0) > 0).map((id) => ({
      id,
      label: t(`appearance.${id === "eyebrows" ? "brows" : id}`),
      count: bySlot.get(id)?.length,
    })),
    ...(manifest.skins.length > 0 ? [{ id: "skin" as const, label: t("appearance.skin"), count: manifest.skins.length }] : []),
    ...(manifest.hairColors.length > 0
      ? [{ id: "hair_color" as const, label: t("appearance.hairColor"), count: manifest.hairColors.length + 1 }]
      : []),
    ...(manifest.eyeColors.length > 0
      ? [{ id: "eye_color" as const, label: t("appearance.eyeColor"), count: manifest.eyeColors.length + 1 }]
      : []),
  ];
  const activeSub = lookTabs.find((entry) => entry.id === sub)?.id ?? lookTabs[0]?.id ?? "hair";

  const searching = query.trim().length > 0;
  const found = useMemo(
    () => (searching ? searchEntries(query, entries, [SETS_GROUP, ...manifest.slots.map((entry) => entry.id)]) : null),
    [searching, query, entries, manifest.slots],
  );

  const card = (entry: Entry, withSlot: boolean) =>
    entry.set ? (
      <SetCard key={entry.key} set={entry.set} worn={isWorn(entry)} />
    ) : entry.piece ? (
      <PieceCard key={entry.key} piece={entry.piece} worn={isWorn(entry)} withSlot={withSlot} />
    ) : null;
  const renderEntry = (entry: Entry) => card(entry, false);
  const renderFound = (entry: Entry) => card(entry, true);

  const piecesOf = (slotId: string) => sorted(entries.filter((entry) => entry.piece?.slot === slotId));

  let results: ReactNode = null;
  let body: ReactNode;
  if (found) {
    results = (
      <div aria-live="polite">
        <CountLabel>{t("search.results", { count: found.total })}</CountLabel>
        {found.total === 0 ? (
          <p className="rounded-tile border-2 border-dashed border-rule-strong px-4 py-6 text-center text-small text-muted">
            {t("search.emptyHint")}
          </p>
        ) : (
          found.groups.map((group) => (
            <section key={group.group} className="mb-5 max-md:mb-3">
              <h3 className="mb-2 flex items-baseline gap-2 text-subhead">
                {group.group === SETS_GROUP ? t("search.sets") : slotLabel(group.group)}
                <span className="text-fine font-bold text-muted tabular-nums">{group.entries.length}</span>
              </h3>
              <Paged
                items={sorted(group.entries)}
                render={renderFound}
                resetKey={`${query}:${group.group}:${sort}`}
                row={row}
                size={group.group === SETS_GROUP ? "set" : "piece"}
              />
            </section>
          ))
        )}
      </div>
    );
  }
  if (tab === "outfits") {
    const list = sorted(entries.filter((entry) => entry.set));
    body = (
      <>
        <CountLabel hidden={row}>{t("count.sets", { count: list.length })}</CountLabel>
        <Paged items={list} render={renderEntry} resetKey={`sets:${sort}`} row={row} size="set" />
      </>
    );
  } else if (tab === "clothing" && activeSlot) {
    const list = piecesOf(activeSlot.id);
    const optional = isOptional(manifest, activeSlot.id);
    body = (
      <div className="flex flex-col gap-2 md:gap-3 lg:grid lg:min-h-0 lg:grid-cols-[minmax(0,11.5rem)_minmax(0,1fr)] lg:gap-4">
        <RovingTabs
          items={clothingSlots.map((entry) => ({
            id: entry.id,
            label: slotLabel(entry.id),
            count: bySlot.get(entry.id)?.length,
            dot: entry.id in picks,
          }))}
          value={activeSlot.id}
          onChange={onSlot}
          label={t("tabs.clothing")}
          idPrefix={ids.slot}
          panelId={ids.slotPanel}
          orientation={row ? "horizontal" : "vertical"}
          className={RAIL}
          tabClassName={railTab}
          labelClassName={RAIL_LABEL}
        />
        <div id={ids.slotPanel} role="tabpanel" aria-labelledby={`${ids.slot}-${activeSlot.id}`} className="min-w-0">
          <CountLabel hidden={row}>{t("count.items", { count: list.length })}</CountLabel>
          <Paged
            items={list}
            render={renderEntry}
            resetKey={`${activeSlot.id}:${sort}`}
            lead={optional ? <NoneCard key="none" slot={activeSlot.id} empty={!(activeSlot.id in picks)} /> : null}
            row={row}
          />
        </div>
      </div>
    );
  } else {
    const color = COLOR_TABS[activeSub];
    const list = color ? [] : piecesOf(activeSub);
    body = (
      <div className="flex flex-col gap-2 md:gap-3 lg:grid lg:min-h-0 lg:grid-cols-[minmax(0,11.5rem)_minmax(0,1fr)] lg:gap-4">
        <RovingTabs
          items={lookTabs}
          value={activeSub}
          onChange={onSub}
          label={t("tabs.appearance")}
          idPrefix={ids.look}
          panelId={ids.lookPanel}
          orientation={row ? "horizontal" : "vertical"}
          className={RAIL}
          tabClassName={railTab}
          labelClassName={RAIL_LABEL}
        />
        <div id={ids.lookPanel} role="tabpanel" aria-labelledby={`${ids.look}-${activeSub}`} className="min-w-0">
          {color ? (
            <SwatchCards colorKey={color} row={row} />
          ) : (
            <>
              <CountLabel hidden={row}>{t("count.items", { count: list.length })}</CountLabel>
              <Paged items={list} render={renderEntry} resetKey={`${activeSub}:${sort}`} row={row} />
            </>
          )}
        </div>
      </div>
    );
  }

  const sortable = Boolean(found) || tab !== "appearance" || !COLOR_TABS[activeSub];
  const sortOptions = STUDIO_SORTS.map((option) => (
    <option key={option} value={option}>
      {t(`sort.${option}`)}
    </option>
  ));

  const tabs = (
    <RovingTabs
      items={[
        { id: "outfits" as const, label: t("tabs.outfits") },
        { id: "clothing" as const, label: t("tabs.clothing") },
        { id: "appearance" as const, label: t("tabs.appearance") },
      ]}
      value={tab}
      onChange={(next) => {
        setQuery("");
        onTab(next);
      }}
      label={t("tabs.label")}
      idPrefix={ids.tab}
      panelId={ids.wardrobe}
      className="flex gap-1 rounded-full border-2 border-line bg-panel p-1"
      tabClassName={segment}
    />
  );

  const searchBox = (
    <div className="mt-3 flex items-center gap-2">
      <label className="relative min-w-0 flex-1">
        <span className="sr-only">{t("search.label")}</span>
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-[1.125rem] -translate-y-1/2 text-muted" strokeWidth={2.5} />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("search.placeholder")}
          enterKeyHint="search"
          className="h-11 w-full min-w-0 rounded-full border-2 border-line bg-paper pr-11 pl-10 text-base text-ink transition-colors duration-150 placeholder:text-muted hover:border-line-strong sm:h-10 sm:text-small [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            aria-label={t("search.clear")}
            onClick={() => setQuery("")}
            className="absolute top-1/2 right-0.5 grid size-10 -translate-y-1/2 cursor-pointer place-items-center rounded-full text-muted hover:text-ink"
          >
            <X aria-hidden className="size-4" strokeWidth={2.75} />
          </button>
        )}
      </label>
      {sortable &&
        (row ? (
          <label
            title={t("sort.label")}
            className="relative grid size-11 flex-none cursor-pointer place-items-center rounded-full border-2 border-line bg-chip text-ink transition-colors duration-150 hover:border-line-strong has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus"
          >
            <ArrowDownUp aria-hidden className="size-5" strokeWidth={2.25} />
            {sort !== "game" && (
              <span aria-hidden className="absolute -top-0.5 -right-0.5 size-3 rounded-full border-2 border-chip bg-action" />
            )}
            <select
              aria-label={t("sort.label")}
              value={sort}
              onChange={(event) => setSort(event.target.value as StudioSort)}
              className="absolute inset-0 size-full cursor-pointer appearance-none rounded-full opacity-0"
            >
              {sortOptions}
            </select>
          </label>
        ) : (
          <Select
            aria-label={t("sort.label")}
            value={sort}
            onChange={(event) => setSort(event.target.value as StudioSort)}
            className="w-40 flex-none"
          >
            {sortOptions}
          </Select>
        ))}
    </div>
  );

  return (
    <div className={cn("flex min-w-0 flex-col", className)}>
      {tabs}
      {!row && searchBox}
      <div
        ref={panelRef}
        id={ids.wardrobe}
        role="tabpanel"
        aria-labelledby={`${ids.tab}-${tab}`}
        className="mt-3 scroll-mt-[calc(var(--spacing-header)+1rem)] md:min-h-64 lg:-mx-1.5 lg:mt-1.5 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:px-1.5 lg:pt-1.5 lg:pb-2"
      >
        {!row && results ? results : body}
      </div>
      {row && searchBox}
      {row && results && <div className="mt-3">{results}</div>}
    </div>
  );
}
