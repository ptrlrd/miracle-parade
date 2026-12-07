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
import { chipClasses } from "@/app/components/ui";
import { cn } from "@/lib/cn";
import { localize } from "@/lib/localize";

const WEAR_EVENT = "mp-wear-change";
const SETS_TAB = "sets";
const LOOK_TAB = "look";
const STAGE_BUTTON =
  "pointer-events-auto inline-flex size-10 cursor-pointer items-center justify-center rounded-full border-2 border-line bg-chip text-ink transition-colors duration-150 hover:border-line-strong disabled:cursor-not-allowed disabled:opacity-55";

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

export function OutfitStudio({ wardrobe }: { wardrobe: Wardrobe }) {
  const t = useTranslations("studio");
  const locale = useLocale() as Locale;
  const source = useCharacterManifest();
  const manifest = source.status === "ready" ? source.manifest : null;
  const saved = useCharacter();
  const search = useSyncExternalStore(subscribeWear, readSearch, () => "");
  const [mine, setMine] = useState(true);
  const [tabId, setTabId] = useState<string | null>(null);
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
      className="infobox-pic h-(--stage-h) lg:h-[32rem]"
    />
  );
  if (!manifest) {
    return (
      <div className="section-clothing mx-auto w-full max-w-md [--stage-h:max(34svh,14rem)]">
        {stage}
      </div>
    );
  }

  const slots = manifest.slots.filter((slot) => (bySlot.get(slot.id)?.length ?? 0) > 0);
  const tabs = [
    ...(manifest.sets.length > 0
      ? [{ id: SETS_TAB, label: t("sets"), count: manifest.sets.length }]
      : []),
    { id: LOOK_TAB, label: t("look"), count: undefined },
    ...slots.map((slot) => ({
      id: `slot:${slot.id}`,
      label: localize(slot.label, locale),
      count: bySlot.get(slot.id)?.length,
    })),
  ];
  const tab = tabs.find((entry) => entry.id === tabId) ?? tabs[0];
  const slot = slots.find((entry) => `slot:${entry.id}` === tab.id);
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
    <div className="section-clothing flex flex-col [--stage-h:max(34svh,14rem)] lg:grid lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:items-start lg:gap-7">
      <div className="z-10 -mx-3.5 bg-sheet px-3.5 max-lg:sticky max-lg:top-(--spacing-header) sm:-mx-[1.625rem] sm:px-[1.625rem] lg:sticky lg:top-[calc(var(--spacing-header)+1rem)] lg:mx-0 lg:bg-transparent lg:px-0">
        <div className="relative">
          {stage}
          <div className="pointer-events-none absolute top-2 right-2 flex flex-col gap-1.5">
            {saved ? (
              <button
                type="button"
                aria-pressed={mine}
                aria-label={t("useMine")}
                title={t("useMine")}
                onClick={() => setMine(!mine)}
                className={cn(STAGE_BUTTON, mine && "border-action-press bg-action text-action-ink")}
              >
                <UserRound aria-hidden className="size-[1.125rem]" />
              </button>
            ) : (
              <Link
                href="/account#character"
                aria-label={t("makeMine")}
                title={t("makeMine")}
                className={STAGE_BUTTON}
              >
                <UserRound aria-hidden className="size-[1.125rem]" />
              </Link>
            )}
            <button
              type="button"
              disabled={!changed}
              aria-label={t("reset")}
              title={t("reset")}
              onClick={() => writeLook([], {})}
              className={STAGE_BUTTON}
            >
              <RotateCcw aria-hidden className="size-[1.125rem]" />
            </button>
            <button
              type="button"
              aria-label={t("copyLink")}
              title={t("copyLink")}
              onClick={share}
              className={STAGE_BUTTON}
            >
              {copied ? (
                <Check aria-hidden className="size-[1.125rem]" />
              ) : (
                <Link2 aria-hidden className="size-[1.125rem]" />
              )}
            </button>
          </div>
          <p
            role="status"
            className={cn(
              "pointer-events-none absolute top-2 right-14 rounded-full bg-ink px-3 py-1 text-fine font-extrabold text-paper transition-opacity duration-150",
              copied ? "opacity-100" : "opacity-0",
            )}
          >
            {copied ? t("copied") : ""}
          </p>
        </div>
      </div>

      <div className="flex min-w-0 flex-col">
        <div
          role="tablist"
          aria-label={t("title")}
          className="z-10 -mx-3.5 flex gap-1.5 overflow-x-auto bg-sheet px-3.5 py-2.5 [scrollbar-width:none] max-lg:sticky max-lg:top-[calc(var(--spacing-header)+var(--stage-h))] sm:-mx-[1.625rem] sm:px-[1.625rem] lg:mx-0 lg:flex-wrap lg:overflow-visible lg:bg-transparent lg:p-0"
        >
          {tabs.map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="tab"
              id={`studio-tab-${entry.id}`}
              aria-selected={entry.id === tab.id}
              aria-controls="studio-panel"
              onClick={(event) => {
                const strip = event.currentTarget.parentElement;
                setTabId(entry.id);
                event.currentTarget.scrollIntoView({ inline: "center", block: "nearest" });
                requestAnimationFrame(() => {
                  const panel = document.getElementById("studio-panel");
                  if (!panel || !strip) return;
                  if (panel.getBoundingClientRect().top < strip.getBoundingClientRect().bottom) {
                    panel.scrollIntoView({ block: "start" });
                  }
                });
              }}
              className={cn(chipClasses({ pressed: entry.id === tab.id, roomy: true }), "flex-none")}
            >
              {entry.label}
              {entry.count !== undefined && (
                <span className="tabular-nums opacity-75">{entry.count}</span>
              )}
            </button>
          ))}
        </div>

        <div
          role="tabpanel"
          id="studio-panel"
          aria-labelledby={`studio-tab-${tab.id}`}
          className="mt-2 min-h-56 scroll-mt-[calc(var(--spacing-header)+var(--stage-h)+4rem)] lg:mt-4 lg:scroll-mt-[calc(var(--spacing-header)+1rem)]"
        >
          {tab.id === SETS_TAB && (
            <>
              <p className="text-fine text-muted">{t("setsHint")}</p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {manifest.sets.map((set) => {
                  const active = wearsSet(picks, set);
                  return (
                    <button
                      key={set.slug}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setPicks(wearSet(manifest, picks, set))}
                      className={chipClasses({ pressed: active, roomy: true })}
                    >
                      {localize(set.name, locale)}
                    </button>
                  );
                })}
              </div>
            </>
          )}
          {tab.id === LOOK_TAB && <LookPicker manifest={manifest} look={look} onPick={paint} />}
          {slot && (
            <PieceGrid
              pieces={bySlot.get(slot.id) ?? []}
              worn={worn.find((piece) => piece.slot === slot.id)?.id}
              wardrobe={wardrobe}
              onPick={(id) => setPicks(wear(manifest, picks, id))}
              onClear={
                isOptional(manifest, slot.id) ? () => setPicks(takeOff(picks, slot.id)) : undefined
              }
            />
          )}
        </div>

        {worn.length > 0 && (
          <section
            aria-labelledby="studio-wearing"
            className="mt-5 border-t-[3px] border-dotted border-line pt-4"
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
