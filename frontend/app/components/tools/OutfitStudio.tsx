"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { Check, Link2, RotateCcw, UserRound, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCharacter } from "@/app/components/character/character-store";
import { useCharacterManifest } from "@/app/components/character/manifest-store";
import { LookPicker } from "@/app/components/character/LookPicker";
import {
  PieceGrid,
  pieceHref,
  pieceName,
  type Wardrobe,
} from "@/app/components/character/PiecePicker";
import { CharacterStage } from "@/app/components/model/CharacterStage";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import {
  colorsOf,
  decodeColors,
  decodeWear,
  EMPTY_LOOK,
  idsFromPicks,
  isOptional,
  mergeLooks,
  OWN_COLOR,
  picksFromIds,
  resolveOutfit,
  studioHref,
  studioSearch,
  takeOff,
  wear,
  wearSet,
  wearsSet,
  WEAR_PARAM,
  type LookColor,
  type LookColors,
} from "@/lib/character";
import { cn } from "@/lib/cn";
import { localize } from "@/lib/localize";

const WEAR_EVENT = "mp-wear-change";
const SETS_SHOWN = 10;

function subscribeWear(onChange: () => void): () => void {
  window.addEventListener("popstate", onChange);
  window.addEventListener(WEAR_EVENT, onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(WEAR_EVENT, onChange);
  };
}

function readSearch(): string {
  return window.location.search;
}

function writeLook(ids: number[], colors: LookColors): void {
  const url = new URL(window.location.href);
  url.search = studioSearch(ids, colors);
  window.history.replaceState(window.history.state, "", url);
  window.dispatchEvent(new Event(WEAR_EVENT));
}

function chip(active: boolean): string {
  return cn(
    "inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border-2 px-3 text-fine font-extrabold transition-colors duration-150",
    active
      ? "border-ink bg-ink text-paper"
      : "border-line bg-chip text-ink hover:border-line-strong",
  );
}

export function OutfitStudio({ wardrobe }: { wardrobe: Wardrobe }) {
  const t = useTranslations("studio");
  const locale = useLocale() as Locale;
  const source = useCharacterManifest();
  const manifest = source.status === "ready" ? source.manifest : null;
  const saved = useCharacter();
  const search = useSyncExternalStore(subscribeWear, readSearch, () => "");
  const [mine, setMine] = useState(true);
  const [slotId, setSlotId] = useState<string | null>(null);
  const [allSets, setAllSets] = useState(false);
  const [copied, setCopied] = useState(false);

  const picks = useMemo(
    () =>
      manifest
        ? picksFromIds(manifest, decodeWear(new URLSearchParams(search).get(WEAR_PARAM)))
        : {},
    [manifest, search],
  );
  const colors = useMemo(() => decodeColors(search), [search]);
  const look = useMemo(
    () => (manifest ? mergeLooks(manifest, mine ? saved : null, picks, colors) : EMPTY_LOOK),
    [manifest, mine, saved, picks, colors],
  );
  const worn = useMemo(
    () => (manifest ? resolveOutfit(manifest, look).worn.map((entry) => entry.piece) : []),
    [manifest, look],
  );
  const bySlot = useMemo(() => {
    const groups = new Map<string, (typeof worn)[number][]>();
    for (const piece of Object.values(manifest?.pieces ?? {})) {
      groups.set(piece.slot, [...(groups.get(piece.slot) ?? []), piece]);
    }
    return groups;
  }, [manifest]);

  const stage = (
    <CharacterStage
      look={look}
      label={t("stageLabel")}
      className="infobox-pic h-[36svh] min-h-56 lg:h-[32rem]"
    />
  );
  if (!manifest) {
    return <div className="section-clothing mx-auto w-full max-w-md">{stage}</div>;
  }

  const slots = manifest.slots.filter((slot) => (bySlot.get(slot.id)?.length ?? 0) > 0);
  const slot = slots.find((entry) => entry.id === slotId) ?? slots[0];
  const setPicks = (next: Record<string, number>) =>
    writeLook(idsFromPicks(manifest, next), colors);
  const base = colorsOf(mine ? saved : null);
  const paint = (key: LookColor, id: string | null) => {
    const next = { ...colors };
    if (id) next[key] = id;
    else if (base[key]) next[key] = OWN_COLOR;
    else delete next[key];
    writeLook(idsFromPicks(manifest, picks), next);
  };
  const changed = Object.keys(picks).length > 0 || Object.keys(colors).length > 0;
  const sets = allSets
    ? manifest.sets
    : manifest.sets.filter((set, at) => at < SETS_SHOWN || wearsSet(picks, set));
  const share = () => {
    void navigator.clipboard
      ?.writeText(
        new URL(
          studioHref(idsFromPicks(manifest, look.pieces), colorsOf(look)),
          window.location.href,
        ).href,
      )
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => {});
  };

  return (
    <div className="section-clothing flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:items-start lg:gap-7">
      <div className="max-lg:contents lg:sticky lg:top-[calc(var(--spacing-header)+1rem)]">
        <div className="z-10 -mx-3.5 bg-sheet px-3.5 max-lg:sticky max-lg:top-(--spacing-header) sm:-mx-[1.625rem] sm:px-[1.625rem] lg:mx-0 lg:bg-transparent lg:px-0">
          {stage}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 lg:mt-2">
          {saved ? (
            <button
              type="button"
              aria-pressed={mine}
              onClick={() => setMine(!mine)}
              className={chip(mine)}
            >
              <UserRound aria-hidden className="size-4" />
              {t("useMine")}
            </button>
          ) : (
            <Link href="/account#character" className={chip(false)}>
              <UserRound aria-hidden className="size-4" />
              {t("makeMine")}
            </Link>
          )}
          <button
            type="button"
            disabled={!changed}
            onClick={() => writeLook([], {})}
            className={cn(chip(false), "disabled:cursor-not-allowed disabled:opacity-55")}
          >
            <RotateCcw aria-hidden className="size-4" />
            {t("reset")}
          </button>
          <button type="button" onClick={share} className={chip(false)}>
            {copied ? (
              <Check aria-hidden className="size-4" />
            ) : (
              <Link2 aria-hidden className="size-4" />
            )}
            <span role="status">{copied ? t("copied") : t("copyLink")}</span>
          </button>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-5">
        <section aria-labelledby="studio-look">
          <h2 id="studio-look" className="mb-2 text-subhead">
            {t("look")}
          </h2>
          <LookPicker manifest={manifest} look={look} onPick={paint} compact />
        </section>
        {manifest.sets.length > 0 && (
          <section aria-labelledby="studio-sets">
            <h2 id="studio-sets" className="text-subhead">
              {t("sets")}
            </h2>
            <p className="mt-0.5 text-fine text-muted">{t("setsHint")}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {sets.map((set) => {
                const active = wearsSet(picks, set);
                return (
                  <button
                    key={set.slug}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setPicks(wearSet(manifest, picks, set))}
                    className={chip(active)}
                  >
                    {localize(set.name, locale)}
                  </button>
                );
              })}
              {manifest.sets.length > SETS_SHOWN && (
                <button
                  type="button"
                  aria-expanded={allSets}
                  onClick={() => setAllSets(!allSets)}
                  className="link min-h-9 cursor-pointer px-1.5 text-fine"
                >
                  {allSets
                    ? t("fewerSets")
                    : t("moreSets", { count: manifest.sets.length - sets.length })}
                </button>
              )}
            </div>
          </section>
        )}

        {slot && (
          <section aria-labelledby="studio-pieces">
            <h2 id="studio-pieces" className="text-subhead">
              {t("pieces")}
            </h2>
            <div role="tablist" aria-label={t("pieces")} className="mt-2 flex flex-wrap gap-1.5">
              {slots.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  role="tab"
                  aria-selected={entry.id === slot.id}
                  onClick={() => setSlotId(entry.id)}
                  className={chip(entry.id === slot.id)}
                >
                  {localize(entry.label, locale)}
                  <span className="tabular-nums opacity-75">{bySlot.get(entry.id)?.length}</span>
                </button>
              ))}
            </div>
            <div className="mt-3">
              <PieceGrid
                pieces={bySlot.get(slot.id) ?? []}
                worn={worn.find((piece) => piece.slot === slot.id)?.id}
                wardrobe={wardrobe}
                onPick={(id) => setPicks(wear(manifest, picks, id))}
                onClear={
                  isOptional(manifest, slot.id)
                    ? () => setPicks(takeOff(picks, slot.id))
                    : undefined
                }
              />
            </div>
          </section>
        )}

        {worn.length > 0 && (
          <section
            aria-labelledby="studio-wearing"
            className="border-t-[3px] border-dotted border-line pt-4"
          >
            <h2 id="studio-wearing" className="text-subhead">
              {t("wearing")}
            </h2>
            <ul className="mt-1.5">
              {worn.map((piece) => {
                const href = pieceHref(piece, wardrobe);
                const name = pieceName(piece, wardrobe, locale);
                const label = manifest.slots.find((entry) => entry.id === piece.slot)?.label;
                return (
                  <li
                    key={piece.id}
                    className="flex min-h-10 items-center gap-x-3 border-b-2 border-dashed border-line py-1 last:border-b-0"
                  >
                    <span className="w-24 flex-none text-fine font-extrabold text-muted">
                      {localize(label, locale)}
                    </span>
                    <span className="min-w-0 flex-1 text-small font-bold">
                      {href ? (
                        <Link href={href} className="link">
                          {name}
                        </Link>
                      ) : (
                        name
                      )}
                    </span>
                    {picks[piece.slot] === piece.id && (
                      <button
                        type="button"
                        aria-label={t("takeOff", { name })}
                        title={t("takeOff", { name })}
                        onClick={() => setPicks(takeOff(picks, piece.slot))}
                        className="inline-flex size-8 flex-none cursor-pointer items-center justify-center rounded-full text-muted hover:bg-raise hover:text-ink"
                      >
                        <X aria-hidden className="size-4" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
