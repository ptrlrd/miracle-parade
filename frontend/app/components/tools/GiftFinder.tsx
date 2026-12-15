"use client";

import { useId, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { IconTile, Segmented, TextInput, chipClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import {
  giftIndex,
  hasGiftData,
  matchGifts,
  type GiftNeighbor,
  type GiftThing,
} from "@/lib/gift-tastes";

type View = "neighbor" | "gift";

const SHOWN_AT_FIRST = 40;

function Thing({ thing }: { thing: GiftThing }) {
  if (!thing.href) {
    return (
      <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full border-2 border-line bg-chip py-0.5 pr-2.5 pl-1.5 text-small font-bold">
        {thing.art ? <IconTile entity={thing.art} size="xs" /> : <span aria-hidden className="w-1" />}
        <span className="min-w-0">{thing.name}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      {thing.art && <IconTile entity={thing.art} size="xs" />}
      {thing.href ? (
        <Link href={thing.href} className="link min-w-0 font-bold">
          {thing.name}
        </Link>
      ) : (
        <span className="min-w-0 font-bold">{thing.name}</span>
      )}
    </span>
  );
}

function ThingGroup({ label, things }: { label: string; things: GiftThing[] }) {
  if (things.length === 0) return null;
  return (
    <div className="border-b-2 border-dashed border-line py-2.5 last:border-b-0 last:pb-0 sm:flex sm:gap-4">
      <dt className="flex-none text-fine font-extrabold text-muted sm:w-28 sm:pt-1">{label}</dt>
      <dd className="mt-1 min-w-0 sm:mt-0">
        <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          {things.map((thing) => (
            <li key={thing.key} className="min-w-0">
              <Thing thing={thing} />
            </li>
          ))}
        </ul>
      </dd>
    </div>
  );
}

function NeighborLink({ neighbor }: { neighbor: GiftNeighbor }) {
  return (
    <Link href={neighbor.href} className="inline-flex min-w-0 items-center gap-1.5 font-bold">
      <IconTile entity={neighbor.art} size="xs" />
      <span className="link min-w-0">{neighbor.name}</span>
    </Link>
  );
}

function NeighborGroup({ label, neighbors }: { label: string; neighbors: GiftNeighbor[] }) {
  if (neighbors.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <dt className="text-fine font-extrabold text-muted">{label}</dt>
      {neighbors.map((neighbor) => (
        <dd key={neighbor.id} className="min-w-0">
          <NeighborLink neighbor={neighbor} />
        </dd>
      ))}
    </div>
  );
}

export function GiftFinder({ neighbors }: { neighbors: GiftNeighbor[] }) {
  const t = useTranslations("gifts");
  const uid = useId();
  const known = useMemo(() => neighbors.filter(hasGiftData), [neighbors]);
  const unknown = useMemo(() => neighbors.filter((neighbor) => !hasGiftData(neighbor)), [neighbors]);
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
  const matched = useMemo(() => matchGifts(index, query), [index, query]);
  const shown = all || query.trim() ? matched : matched.slice(0, SHOWN_AT_FIRST);

  return (
    <div className="flex flex-col gap-5">
      <Segmented<View>
        label={t("viewLabel")}
        panelId={`${uid}-panel`}
        value={view}
        onChange={setView}
        options={(["neighbor", "gift"] as const).map((value) => ({
          value,
          id: `${uid}-tab-${value}`,
          label: t(value === "neighbor" ? "byNeighbor" : "byGift"),
        }))}
        className="sm:w-fit"
      />

      <div
        role="tabpanel"
        id={`${uid}-panel`}
        aria-labelledby={`${uid}-tab-${view}`}
        className="flex flex-col gap-5"
      >
        {known.length === 0 && (
          <p className="rounded-ctl bg-note px-3.5 py-2.5 font-bold">{t("empty")}</p>
        )}

        {view === "neighbor" && neighbor && (
          <>
            <fieldset className="min-w-0">
              <legend className="font-display text-lead font-extrabold">{t("pickNeighbor")}</legend>
              <ul className="-mx-1 mt-2 flex snap-x gap-2 overflow-x-auto px-1 pb-2 sm:mx-0 sm:grid sm:grid-cols-5 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-8">
                {known.map((entry) => {
                  const pressed = entry.id === neighbor.id;
                  return (
                    <li key={entry.id} className="w-[4.75rem] flex-none snap-start sm:w-auto sm:min-w-0">
                      <button
                        type="button"
                        aria-pressed={pressed}
                        onClick={() => choose(entry.id)}
                        className={cn(
                          "block h-full w-full cursor-pointer rounded-ctl border-2 p-1.5 text-center text-micro leading-[1.15] font-bold transition-colors duration-150",
                          pressed
                            ? "border-action-press bg-action text-action-ink"
                            : "border-line bg-chip text-ink hover:border-line-strong",
                        )}
                      >
                        <IconTile entity={entry.art} size="fill" className="mb-1" />
                        <span className="line-clamp-2 break-words">{entry.name}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </fieldset>

            <section ref={answer} aria-live="polite" className="panel">
              <div className="flex items-center gap-3">
                <IconTile entity={neighbor.art} size="lg" />
                <div className="min-w-0 flex-1">
                  <h2 className="text-headline leading-tight">{neighbor.name}</h2>
                  <Link href={neighbor.href} className="link inline-block py-1 text-small whitespace-nowrap">
                    {t("openPage", { name: neighbor.name })}
                  </Link>
                </div>
              </div>
              <dl className="mt-2">
                <ThingGroup label={t("loved")} things={neighbor.loved} />
                <ThingGroup label={t("liked")} things={neighbor.liked} />
                <ThingGroup label={t("alsoLikes")} things={neighbor.alsoLikes} />
                <ThingGroup
                  label={t("dislikes")}
                  things={[...neighbor.disliked, ...neighbor.alsoDislikes]}
                />
              </dl>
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
            {matched.length === 0 ? (
              <p className="text-small text-muted">{t("noMatch")}</p>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {shown.map((entry) => (
                  <li
                    key={entry.thing.key}
                    className="rounded-ctl border-2 border-line bg-paper px-3 py-2.5"
                  >
                    <Thing thing={entry.thing} />
                    <dl className="mt-1.5 flex flex-col gap-1.5">
                      <NeighborGroup label={t("lovedBy")} neighbors={entry.loves} />
                      <NeighborGroup label={t("likedBy")} neighbors={entry.likes} />
                      <NeighborGroup label={t("dislikedBy")} neighbors={entry.dislikes} />
                    </dl>
                  </li>
                ))}
              </ul>
            )}
            {shown.length < matched.length && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setAll(true)}
                  className={chipClasses({ roomy: true })}
                >
                  {t("showAll", { count: matched.length - shown.length })}
                </button>
              </div>
            )}
          </>
        )}

        {unknown.length > 0 && (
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
