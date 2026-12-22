"use client";

import { useId, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { IconTile, ScrollFade, Segmented, TextInput, chipClasses } from "@/app/components/ui";
import { GiftTastes, type GiftTasteLabels } from "@/app/components/entity/GiftTastes";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import {
  carrierEntries,
  giftIndex,
  hasGiftData,
  isTasteKey,
  lacksGiftData,
  matchGifts,
  tasteItem,
  tasteTag,
  type GiftCarrier,
  type GiftEntry,
  type GiftNeighbor,
  type GiftThing,
} from "@/lib/gift-tastes";

type View = "neighbor" | "gift";

const SHOWN_AT_FIRST = 40;

function Thing({ thing }: { thing: GiftThing }) {
  const label = (
    <>
      {thing.art && <IconTile entity={thing.art} size="xs" />}
      <span className="min-w-0">{thing.name}</span>
    </>
  );
  if (!thing.href) return <span className="inline-flex min-w-0 items-center gap-1.5 font-bold">{label}</span>;
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      {thing.art && <IconTile entity={thing.art} size="xs" />}
      <Link href={thing.href} className="link inline-flex min-h-11 min-w-0 items-center font-bold sm:min-h-0">
        {thing.name}
      </Link>
    </span>
  );
}

function NeighborLink({ neighbor }: { neighbor: GiftNeighbor }) {
  return (
    <Link href={neighbor.href} className="inline-flex min-h-11 min-w-0 items-center gap-1.5 font-bold sm:min-h-0">
      <IconTile entity={neighbor.art} size="xs" />
      <span className="link min-w-0">{neighbor.name}</span>
    </Link>
  );
}

function NeighborCell({ label, neighbors }: { label: string; neighbors: GiftNeighbor[] }) {
  return (
    <div className={cn("min-w-0", neighbors.length === 0 && "max-sm:hidden")}>
      <dt className="text-fine font-extrabold text-muted sm:sr-only">{label}</dt>
      <dd className="mt-0.5 sm:mt-0">
        {neighbors.length === 0 ? (
          <span aria-hidden className="text-muted">
            –
          </span>
        ) : (
          <ul className="flex flex-col gap-1">
            {neighbors.map((neighbor) => (
              <li key={neighbor.id} className="min-w-0">
                <NeighborLink neighbor={neighbor} />
              </li>
            ))}
          </ul>
        )}
      </dd>
    </div>
  );
}

const GIFT_ROW = "sm:grid-cols-[minmax(0,1.2fr)_repeat(3,minmax(0,1fr))]";

function GiftTable({ title, entries }: { title: string; entries: GiftEntry[] }) {
  const t = useTranslations("gifts");
  if (entries.length === 0) return null;
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <h3 className="font-display text-lead font-extrabold">{title}</h3>
      <div className="overflow-hidden rounded-ctl border border-line-strong bg-paper">
        <div
          aria-hidden
          className={cn(
            "hidden gap-4 border-b-2 border-line bg-panel px-3.5 py-2 text-fine font-extrabold sm:grid",
            GIFT_ROW,
          )}
        >
          <span>{t("colGift")}</span>
          <span>{t("lovedBy")}</span>
          <span>{t("likedBy")}</span>
          <span>{t("dislikedBy")}</span>
        </div>
        <ul className="divide-y divide-line">
          {entries.map((entry) => (
            <li key={entry.thing.key} className={cn("grid gap-x-4 gap-y-1.5 px-3.5 py-2.5", GIFT_ROW)}>
              <Thing thing={entry.thing} />
              <dl className="contents">
                <NeighborCell label={t("lovedBy")} neighbors={entry.loves} />
                <NeighborCell label={t("likedBy")} neighbors={entry.likes} />
                <NeighborCell label={t("dislikedBy")} neighbors={entry.dislikes} />
              </dl>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function GiftFinder({
  neighbors,
  carriers = [],
  tasteLabels,
}: {
  neighbors: GiftNeighbor[];
  carriers?: GiftCarrier[];
  tasteLabels: GiftTasteLabels;
}) {
  const t = useTranslations("gifts");
  const uid = useId();
  const known = useMemo(() => neighbors.filter(hasGiftData), [neighbors]);
  const unknown = useMemo(() => neighbors.filter(lacksGiftData), [neighbors]);
  const index = useMemo(() => giftIndex(known), [known]);
  const [view, setView] = useState<View>("neighbor");
  const [chosen, setChosen] = useState(known[0]?.id ?? "");
  const [query, setQuery] = useState("");
  const [all, setAll] = useState(false);
  const answer = useRef<HTMLElement>(null);

  const choose = (id: string) => {
    setChosen(id);
    if (!window.matchMedia("(max-width: 639px)").matches) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    requestAnimationFrame(() => answer.current?.scrollIntoView({ block: "start", behavior: still ? "auto" : "smooth" }));
  };

  const neighbor = known.find((entry) => entry.id === chosen) ?? known[0];
  const matched = useMemo(() => {
    const collator = new Intl.Collator(undefined, { sensitivity: "base" });
    const taste = (entry: GiftEntry) => Number(isTasteKey(entry.thing.key));
    return matchGifts(index, query).sort(
      (a, b) => taste(a) - taste(b) || collator.compare(a.thing.name, b.thing.name),
    );
  }, [index, query]);
  const isTaste = (entry: GiftEntry) => isTasteKey(entry.thing.key);
  const carried = useMemo(() => carrierEntries(carriers, known, query), [carriers, known, query]);
  const carriedKeys = new Set(carried.map((entry) => entry.thing.key));
  const items = matched.filter((entry) => !isTaste(entry) && !carriedKeys.has(entry.thing.key));
  const tastes = matched.filter(isTaste);
  const shownItems = all || query.trim() ? items : items.slice(0, SHOWN_AT_FIRST);

  return (
    <div className="flex flex-col gap-5">
      <Segmented<View>
        legend={t("viewLabel")}
        value={view}
        onChange={setView}
        options={(["neighbor", "gift"] as const).map((value) => ({
          value,
          label: t(value === "neighbor" ? "byNeighbor" : "byGift"),
        }))}
        className="sm:w-fit"
      />

      <div className="flex flex-col gap-5">
        {known.length === 0 && (
          <p className="rounded-ctl bg-note px-3.5 py-2.5 font-bold">{t("empty")}</p>
        )}

        {view === "neighbor" && neighbor && (
          <>
            <fieldset className="min-w-0">
              <legend className="font-display text-lead font-extrabold">{t("pickNeighbor")}</legend>
              <ScrollFade className="-mx-1 mt-2 overflow-x-auto px-1 pb-2 sm:mx-0 sm:overflow-visible sm:px-0 sm:pb-0">
                <ul className="flex snap-x gap-2 sm:grid sm:grid-cols-5 lg:grid-cols-8">
                  {known.map((entry) => {
                    const pressed = entry.id === neighbor.id;
                    return (
                      <li key={entry.id} className="w-[5.5rem] flex-none snap-start sm:w-auto sm:min-w-0">
                        <button
                          type="button"
                          aria-pressed={pressed}
                          onClick={() => choose(entry.id)}
                          className={cn(
                            "block h-full w-full cursor-pointer rounded-ctl border-2 px-1 py-1.5 text-center text-micro leading-[1.15] font-bold transition-colors duration-150",
                            pressed
                              ? "border-pick bg-pick text-pick-ink"
                              : "border-line bg-chip text-ink hover:border-line-strong",
                          )}
                        >
                          <IconTile entity={entry.art} size="fill" className="mb-1" />
                          <span className="line-clamp-2 hyphens-auto break-words">{entry.name}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </ScrollFade>
            </fieldset>

            <section ref={answer} aria-live="polite" className="panel">
              <div className="flex items-center gap-3">
                <IconTile entity={neighbor.art} size="lg" />
                <div className="min-w-0 flex-1">
                  <h2 className="text-headline leading-tight">{neighbor.name}</h2>
                  <Link href={neighbor.href} className="link inline-flex min-h-11 items-center text-small whitespace-nowrap sm:min-h-0">
                    {t("openPage", { name: neighbor.name })}
                  </Link>
                </div>
              </div>
              <GiftTastes
                idPrefix="finder"
                level="h3"
                framed={false}
                labels={tasteLabels}
                className="mt-4"
                loves={neighbor.loved.flatMap(tasteItem)}
                likes={{
                  items: neighbor.liked.flatMap(tasteItem),
                  tags: [...(neighbor.likedTags?.length ? [] : neighbor.alsoLikes), ...(neighbor.likedTags ?? [])].map(tasteTag),
                }}
                dislikes={{
                  items: neighbor.disliked.flatMap(tasteItem),
                  tags: [
                    ...(neighbor.dislikedTags?.length ? [] : neighbor.alsoDislikes),
                    ...(neighbor.dislikedTags ?? []),
                  ].map(tasteTag),
                }}
              />
            </section>
          </>
        )}

        {view === "gift" && known.length > 0 && (
          <>
            <div className="flex flex-wrap items-center gap-2.5">
              <TextInput
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("search")}
                aria-label={t("search")}
                className="max-w-80"
              />
              <span role="status" className="text-fine text-muted tabular-nums">
                {t("count", { shown: matched.length, total: index.length })}
              </span>
            </div>
            {matched.length + carried.length === 0 ? (
              <p className="text-small text-muted">{t("noMatch")}</p>
            ) : (
              <div className="flex flex-col gap-5">
                <GiftTable title={t("itemsGroup")} entries={shownItems} />
                {shownItems.length < items.length && (
                  <button
                    type="button"
                    onClick={() => setAll(true)}
                    className={cn(chipClasses({ roomy: true }), "-mt-2 self-start")}
                  >
                    {t("showAll", { count: items.length - shownItems.length })}
                  </button>
                )}
                <GiftTable title={t("carriersGroup")} entries={carried} />
                <GiftTable title={t("tastesGroup")} entries={tastes} />
              </div>
            )}
          </>
        )}

        {view === "neighbor" && unknown.length > 0 && (
          <section aria-labelledby={`${uid}-unknown`}>
            <h2 id={`${uid}-unknown`} className="flex flex-wrap items-baseline gap-x-2.5 text-subhead">
              {t("noData")}
              <span className="text-fine font-bold text-muted tabular-nums">{unknown.length}</span>
            </h2>
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-small">
              {unknown.map((entry) => (
                <li key={entry.id} className="min-w-0">
                  <NeighborLink neighbor={entry} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
