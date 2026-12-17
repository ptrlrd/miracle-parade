"use client";

import { Suspense, useEffect, useId, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight, Search, SlidersHorizontal } from "lucide-react";
import {
  BlueprintCard,
  usePieceIndex,
  type PieceIndex,
} from "@/app/components/blueprints/BlueprintParts";
import { ItemPicker } from "@/app/components/tools/ItemPicker";
import { Segmented } from "@/app/components/ui/Segmented";
import { Button, EmptyState, SectionMark, Select, TextInput, buttonClasses, chipClasses } from "@/app/components/ui";
import { useSocial } from "./social-store";
import { Link } from "@/i18n/navigation";
import {
  BLUEPRINT_SERVERS,
  BLUEPRINT_SIZES,
  BLUEPRINT_SORTS,
  EMPTY_QUERY,
  PIECE_KINDS,
  QUERY_MAX,
  blueprintSearch,
  pageCount,
  parseBlueprintQuery,
  pieceKind,
  sharePathFor,
  tagNames,
  type BlueprintPage,
  type BlueprintQuery,
  type BlueprintSort,
  type PostKind,
  type BlueprintTags,
  type TagGroup,
} from "@/lib/blueprints";
import { cn } from "@/lib/cn";
import { editorApi } from "@/lib/editor-api";
import type { IndexEntry } from "@/lib/search-index";
import type { EntityKind } from "@/types/game-data";

interface Loaded {
  key: string;
  round: number;
  page: BlueprintPage | null;
}

export function BlueprintGallery({ tags, kind = "blueprint" }: { tags: BlueprintTags; kind?: PostKind }) {
  return (
    <Suspense fallback={<GalleryView tags={tags} kind={kind} search="" />}>
      <GalleryFromUrl tags={tags} kind={kind} />
    </Suspense>
  );
}

function GalleryFromUrl({ tags, kind }: { tags: BlueprintTags; kind: PostKind }) {
  return <GalleryView tags={tags} kind={kind} search={useSearchParams().toString()} />;
}

function writeUrl(query: BlueprintQuery, push: boolean) {
  const { pathname, hash } = window.location;
  const search = blueprintSearch(query);
  const url = `${pathname}${search ? `?${search}` : ""}${hash}`;
  if (push) window.history.pushState(null, "", url);
  else window.history.replaceState(null, "", url);
}

function chosenPiece(ref: string, index: PieceIndex | null): IndexEntry | null {
  if (!ref) return null;
  return (
    index?.get(ref) ?? {
      id: ref,
      kind: pieceKind(ref) as EntityKind,
      slug: "",
      name: ref,
      catalogNo: 0,
    }
  );
}

function TagFilter({
  legend,
  groups,
  counts,
  value,
  onChange,
}: {
  legend: string;
  groups: readonly TagGroup[];
  counts: Record<string, number> | null;
  value: number | null;
  onChange: (id: number | null) => void;
}) {
  const shown = groups
    .map((group) => ({
      ...group,
      tags: group.tags.filter((tag) => tag.id === value || (counts?.[String(tag.id)] ?? 0) > 0),
    }))
    .filter((group) => group.tags.length > 0);
  if (shown.length === 0) return null;
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="mb-1 font-display text-lead font-extrabold">{legend}</legend>
      {shown.map((group) => (
        <div key={group.id} className="flex flex-col gap-1.5">
          {group.name && <p className="text-fine font-bold text-muted">{group.name}</p>}
          <div className="flex flex-wrap gap-1.5">
            {group.tags.map((tag) => {
              const pressed = tag.id === value;
              return (
                <button
                  key={tag.id}
                  type="button"
                  aria-pressed={pressed}
                  onClick={() => onChange(pressed ? null : tag.id)}
                  className={cn(chipClasses({ pressed }), "min-h-9 max-w-full")}
                >
                  <span className="min-w-0 truncate">{tag.name}</span>
                  <span className="tabular-nums opacity-80">{counts?.[String(tag.id)] ?? 0}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </fieldset>
  );
}

function GalleryView({ tags, kind, search }: { tags: BlueprintTags; kind: PostKind; search: string }) {
  const outfits = kind === "outfit";
  const t = useTranslations("blueprints");
  const ts = useTranslations("blueprintSocial");
  const fb = useTranslations("friendBoard");
  const serverName = useTranslations("server.short");
  const uid = useId();
  const index = usePieceIndex();
  const query = parseBlueprintQuery(search);
  const key = blueprintSearch(query);
  const [round, setRound] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [pieceRound, setPieceRound] = useState(0);
  const resultsRef = useRef<HTMLElement>(null);

  const social = useSocial({ eager: true });
  const signedIn = social.status === "ready";
  const [typed, setTyped] = useState(query.q);
  const [typedFor, setTypedFor] = useState(query.q);
  if (typedFor !== query.q) {
    setTypedFor(query.q);
    setTyped(query.q);
  }

  useEffect(() => {
    const next = typed.trim().slice(0, QUERY_MAX);
    if (next === parseBlueprintQuery(key).q) return;
    const timer = window.setTimeout(() => {
      writeUrl({ ...parseBlueprintQuery(key), q: next, page: 1 }, false);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [typed, key]);

  useEffect(() => {
    let current = true;
    const wanted = parseBlueprintQuery(key);
    (wanted.following ? editorApi.blueprintFeed(wanted.page) : editorApi.blueprints(wanted, kind))
      .then((page) => {
        if (current) setLoaded({ key, round, page });
      })
      .catch(() => {
        if (current) setLoaded({ key, round, page: null });
      });
    return () => {
      current = false;
    };
  }, [key, round, kind]);

  const placeNames = tagNames(tags.places);
  const styleNames = tagNames(tags.styles);
  const waiting = !loaded || loaded.key !== key || loaded.round !== round;
  const page = loaded?.page ?? null;
  const facets = page?.facets ?? null;
  const pages = page ? pageCount(page.total, page.pageSize) : 1;
  const filtered =
    query.place !== null || query.style !== null || Boolean(query.piece) || Boolean(query.size) || Boolean(query.q);
  const nothingShared = page !== null && page.total === 0 && !filtered && !query.server && !query.following;
  const feedOnly = query.following;
  const plain = feedOnly || outfits;
  const activeFilters = [query.place, query.style, query.piece || null, query.size || null].filter(
    (value) => value !== null,
  ).length;

  function change(next: Partial<BlueprintQuery>) {
    writeUrl({ ...query, ...next, page: 1 }, false);
  }

  function goToPage(next: number) {
    writeUrl({ ...query, page: next }, true);
    resultsRef.current?.scrollIntoView({ block: "start" });
  }

  const filterPanel = (
    <div className="flex flex-col gap-5">
      <div key={pieceRound}>
        <ItemPicker
          label={t("hasPiece")}
          kinds={PIECE_KINDS}
          chosen={chosenPiece(query.piece, index)}
          onChoose={(entry) => {
            change({ piece: entry?.id ?? "" });
            if (!entry) setPieceRound(pieceRound + 1);
          }}
        />
      </div>
      <TagFilter
        legend={t("places")}
        groups={tags.places}
        counts={facets?.places ?? null}
        value={query.place}
        onChange={(place) => change({ place })}
      />
      {facets && (
        <fieldset className="flex min-w-0 flex-col gap-2">
          <legend className="mb-1 font-display text-lead font-extrabold">{t("size")}</legend>
          <div className="flex flex-wrap gap-1.5">
            {BLUEPRINT_SIZES.map((size) => {
              const pressed = query.size === size;
              return (
                <button
                  key={size}
                  type="button"
                  aria-pressed={pressed}
                  onClick={() => change({ size: pressed ? "" : size })}
                  className={cn(chipClasses({ pressed }), "min-h-9 max-w-full")}
                >
                  <span className="min-w-0 truncate">{t(`sizes.${size}`)}</span>
                  <span className="tabular-nums opacity-80">{facets.sizes[size] ?? 0}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
      )}
      <TagFilter
        legend={t("styles")}
        groups={tags.styles}
        counts={facets?.styles ?? null}
        value={query.style}
        onChange={(style) => change({ style })}
      />
      {filtered && (
        <Button
          variant="secondary"
          size="sm"
          className="min-h-11 self-start"
          onClick={() => {
            setPieceRound(pieceRound + 1);
            writeUrl({ ...EMPTY_QUERY, server: query.server, sort: query.sort }, false);
          }}
        >
          {t("clearFilters")}
        </Button>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        {signedIn && (
          <Segmented
            legend={ts("show")}
            name={`${uid}-feed`}
            className="auto-cols-max self-start [&>label]:px-3.5 [&>label]:whitespace-nowrap"
            value={query.following ? "following" : "everyone"}
            onChange={(next) => writeUrl({ ...EMPTY_QUERY, following: next === "following" }, false)}
            options={[
              { value: "everyone" as const, label: ts("everyone") },
              { value: "following" as const, label: ts("followingTab") },
            ]}
          />
        )}
        {!feedOnly && (
          <label className="relative flex min-w-0 flex-1 basis-64 items-center">
            <span className="sr-only">{ts("searchLabel")}</span>
            <Search aria-hidden className="pointer-events-none absolute left-3 size-4 text-muted" strokeWidth={2.6} />
            <TextInput
              type="search"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              maxLength={QUERY_MAX}
              placeholder={outfits ? ts("searchOutfits") : ts("searchPlaceholder")}
              className="w-full pl-9"
            />
          </label>
        )}
      </div>
      {!plain && (
      <Segmented
        legend={t("server")}
        name={`${uid}-server`}
        className="max-w-full auto-cols-max self-start [&>label]:px-3.5 [&>label]:whitespace-nowrap"
        value={query.server || "all"}
        onChange={(next) => change({ server: next === "all" ? "" : next })}
        options={[
          { value: "all" as const, label: fb("allServers") },
          ...BLUEPRINT_SERVERS.map((server) => ({ value: server, label: serverName(server) })),
        ]}
      />
      )}

      <div className={cn("grid gap-4 lg:gap-6", !nothingShared && !plain && "lg:grid-cols-[17rem_minmax(0,1fr)]")}>
        <aside aria-labelledby={`${uid}-filters`} className={cn("min-w-0", (nothingShared || plain) && "hidden")}>
          <Button
            variant="secondary"
            className="w-full lg:hidden"
            aria-expanded={filtersOpen}
            aria-controls={`${uid}-filter-panel`}
            onClick={() => setFiltersOpen(!filtersOpen)}
          >
            <SlidersHorizontal aria-hidden className="size-4" strokeWidth={2.6} />
            {activeFilters > 0 ? t("filtersActive", { count: activeFilters }) : t("filters")}
          </Button>
          <div className="sr-only lg:not-sr-only lg:mb-3 lg:flex lg:items-center lg:gap-2.5">
            <SectionMark tone="furniture" className="size-[1.375rem]" />
            <h2 id={`${uid}-filters`} className="lg:text-headline">
              {t("filters")}
            </h2>
          </div>
          <div
            id={`${uid}-filter-panel`}
            className={cn("panel mt-3 lg:mt-0", !filtersOpen && "max-lg:hidden")}
          >
            {filterPanel}
          </div>
        </aside>

        <section ref={resultsRef} aria-labelledby={`${uid}-results`} className="flex min-w-0 scroll-mt-24 flex-col gap-3">
          <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
            <div className="flex flex-wrap items-center gap-x-2.5">
              <SectionMark tone="furniture" className="size-[1.375rem]" />
              <h2 id={`${uid}-results`} className="text-headline">
                {outfits && !feedOnly ? ts("outfitResults") : t("results")}
              </h2>
              {page && (
                <span className="text-fine font-bold text-muted tabular-nums">
                  {outfits || feedOnly ? ts("postCount", { count: page.total }) : t("count", { count: page.total })}
                </span>
              )}
            </div>
            <label className={cn("flex min-w-0 items-center gap-2 text-fine font-bold", feedOnly && "hidden")}>
              {t("sort")}
              <Select
                value={query.sort}
                onChange={(event) => change({ sort: event.target.value as BlueprintSort })}
                className="w-44"
              >
                {BLUEPRINT_SORTS.map((sort) => (
                  <option key={sort} value={sort}>
                    {t(`sorts.${sort}`)}
                  </option>
                ))}
              </Select>
            </label>
          </div>

          {waiting && !page && (
            <p role="status" className="text-small text-muted">
              {t("loading")}
            </p>
          )}
          {!waiting && !page && (
            <div className="flex flex-col items-start gap-2">
              <p role="alert" className="text-small">
                {t("unreachable")}
              </p>
              <Button variant="secondary" onClick={() => setRound(round + 1)}>
                {fb("retry")}
              </Button>
            </div>
          )}
          {page && page.items.length === 0 && !waiting && (
            <EmptyState
              mark="blueprint"
              action={
                filtered || query.server ? (
                  <Button
                    variant="secondary"
                    size="compact"
                    onClick={() => {
                      setPieceRound(pieceRound + 1);
                      writeUrl({ ...EMPTY_QUERY, sort: query.sort }, false);
                    }}
                  >
                    {t("clearFilters")}
                  </Button>
                ) : (
                  <Link href={sharePathFor(kind)} className={buttonClasses({ size: "compact" })}>
                    {outfits ? ts("shareOutfit") : t("share")}
                  </Link>
                )
              }
            >
              {feedOnly
                ? ts("emptyFeed")
                : filtered || query.server
                  ? t("emptyFiltered")
                  : outfits
                    ? ts("emptyOutfits")
                    : t("empty")}
            </EmptyState>
          )}
          {page && page.items.length > 0 && (
            <ul
              aria-busy={waiting}
              className={cn(
                "grid gap-3 transition-opacity duration-150 sm:grid-cols-2 xl:grid-cols-3",
                waiting && "opacity-60",
              )}
            >
              {page.items.map((blueprint) => (
                <li key={blueprint.id} className="min-w-0">
                  <BlueprintCard
                    blueprint={blueprint}
                    placeNames={placeNames}
                    styleNames={styleNames}
                    index={index}
                  />
                </li>
              ))}
            </ul>
          )}
          {page && pages > 1 && (
            <nav aria-label={t("pagination")} className="mt-2 flex items-center justify-between gap-2">
              <Button
                variant="secondary"
                className="min-h-11"
                disabled={query.page <= 1 || waiting}
                onClick={() => goToPage(query.page - 1)}
              >
                <ChevronLeft aria-hidden className="size-4" strokeWidth={2.6} />
                <span className="max-sm:sr-only">{t("previous")}</span>
              </Button>
              <span className="text-small font-bold tabular-nums">
                {t("pageOf", { page: Math.min(query.page, pages), pages })}
              </span>
              <Button
                variant="secondary"
                className="min-h-11"
                disabled={query.page >= pages || waiting}
                onClick={() => goToPage(query.page + 1)}
              >
                <span className="max-sm:sr-only">{t("next")}</span>
                <ChevronRight aria-hidden className="size-4" strokeWidth={2.6} />
              </Button>
            </nav>
          )}
        </section>
      </div>
    </div>
  );
}
