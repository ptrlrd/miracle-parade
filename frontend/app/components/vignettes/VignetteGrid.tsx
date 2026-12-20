"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Star, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Segmented } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import {
  closeStep,
  filterTiles,
  openTileId,
  type OpenOrigin,
  STAR_LEVELS,
  type FieldLabels,
  type TileItem,
  type VignetteGroup,
  type VignetteTile,
} from "@/lib/vignettes";

const ALL = "all";

function subscribe(onChange: () => void): () => void {
  window.addEventListener("hashchange", onChange);
  window.addEventListener("popstate", onChange);
  window.addEventListener("vignette-hash", onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener("popstate", onChange);
    window.removeEventListener("vignette-hash", onChange);
  };
}

function currentHash(): string {
  return window.location.hash;
}

function serverHash(): string {
  return "";
}

function writeHash(id: string | null): void {
  const url = `${window.location.pathname}${window.location.search}${id ? `#${encodeURIComponent(id)}` : ""}`;
  if (id) window.history.pushState(null, "", url);
  else window.history.replaceState(null, "", url);
  window.dispatchEvent(new Event("vignette-hash"));
}

function leaveTile(origin: OpenOrigin): void {
  if (closeStep(origin) === "back") window.history.back();
  else writeHash(null);
}

function Stars({ count }: { count: number | null }) {
  const t = useTranslations("vignettes");
  if (count === null) return null;
  return (
    <span role="img" aria-label={t("stars", { count })} className="inline-flex gap-0.5 text-highlight">
      {Array.from({ length: count }, (_, n) => (
        <Star key={n} aria-hidden className="size-3.5 fill-current" strokeWidth={2} />
      ))}
    </span>
  );
}

function Tags({ tile }: { tile: Pick<VignetteTile, "number" | "special"> }) {
  const t = useTranslations("vignettes");
  if (tile.number === null && !tile.special) return null;
  return (
    <span className="flex flex-wrap items-center gap-1.5 text-fine font-bold text-muted">
      {tile.number !== null && <span className="tabular-nums">{t("number", { number: tile.number })}</span>}
      {tile.special && <span className="rounded-full bg-raise px-2 text-ink">{t("special")}</span>}
    </span>
  );
}

function ItemList({ items }: { items: TileItem[] }) {
  return (
    <ul className="flex flex-col gap-1.5">
      {items.map((item, n) => (
        <li key={n} className="flex items-center gap-2">
          {item.icon && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={item.icon} alt="" width={32} height={32} loading="lazy" decoding="async" className="size-8 flex-none object-contain" />
          )}
          {item.href ? (
            <Link href={item.href} className="link min-w-0 [overflow-wrap:anywhere]">
              {item.name}
            </Link>
          ) : (
            <span className="min-w-0 [overflow-wrap:anywhere]">{item.name}</span>
          )}
          {item.qty !== undefined && <span className="text-muted tabular-nums">×{item.qty}</span>}
        </li>
      ))}
    </ul>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-fine font-extrabold text-muted">{label}</dt>
      <dd className="mt-1">{children}</dd>
    </div>
  );
}

function Details({ tile, labels }: { tile: VignetteTile; labels: Partial<FieldLabels> }) {
  const t = useTranslations("vignettes");
  return (
    <dl className="flex flex-col gap-4">
      {tile.size && <Fact label={labels.size ?? t("size")}>{tile.size}</Fact>}
      {tile.items.length > 0 && (
        <Fact label={labels.items ?? t("items")}>
          <ItemList items={tile.items} />
        </Fact>
      )}
      {tile.needs.length > 0 && (
        <Fact label={labels.other ?? t("needs")}>
          <ul className="flex flex-col gap-1">
            {tile.needs.map((need, n) => (
              <li key={n}>{need}</li>
            ))}
          </ul>
        </Fact>
      )}
      {tile.rules.length > 0 && (
        <Fact label={labels.rules ?? t("rules")}>
          <ul className="flex flex-col gap-1">
            {tile.rules.map((rule, n) => (
              <li key={n}>{rule}</li>
            ))}
          </ul>
        </Fact>
      )}
      {tile.neighbors.length > 0 && (
        <Fact label={labels.neighbor ?? t("neighbor")}>
          <ItemList items={tile.neighbors} />
        </Fact>
      )}
      {tile.attracts.length > 0 && (
        <Fact label={labels.attracts ?? t("attracts")}>
          <ItemList items={tile.attracts} />
        </Fact>
      )}
      {tile.rewards.length > 0 && (
        <Fact label={labels.reward ?? t("reward")}>
          <ItemList items={tile.rewards} />
        </Fact>
      )}
    </dl>
  );
}

function TileDialog({
  tile,
  labels,
  onClose,
}: {
  tile: VignetteTile;
  labels: Partial<FieldLabels>;
  onClose: () => void;
}) {
  const t = useTranslations("vignettes");
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const closing = useRef(onClose);

  useEffect(() => {
    closing.current = onClose;
  });

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}title`}
      onCancel={(event) => {
        event.preventDefault();
        closing.current();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) closing.current();
      }}
      className={cn(
        "sheet m-auto box-border max-h-[min(88dvh,46rem)] w-[calc(100%-2rem)] max-w-[min(32rem,calc(100vw-2rem))] min-w-0 flex-col overflow-hidden p-0 text-ink backdrop:bg-scrim/70 open:flex",
        "max-sm:mb-0 max-sm:max-h-[88dvh] max-sm:w-full max-sm:max-w-full max-sm:rounded-b-none max-sm:border-b-0",
      )}
    >
      <div className="flex items-center justify-between gap-3 border-b-2 border-panel py-2 pr-2 pl-4 sm:pl-5">
        <div className="min-w-0">
          <h2 id={`${id}title`} className="text-subhead [overflow-wrap:anywhere] hyphens-auto">
            {tile.name}
          </h2>
          <Tags tile={tile} />
          <Stars count={tile.stars} />
        </div>
        <button
          type="button"
          aria-label={t("close")}
          onClick={() => closing.current()}
          className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink transition-colors duration-150 hover:bg-raise"
        >
          <X aria-hidden className="size-5" strokeWidth={2.5} />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:px-5">
        <Details tile={tile} labels={labels} />
      </div>
    </dialog>
  );
}

export function VignetteGrid({
  groups,
  labels,
}: {
  groups: VignetteGroup[];
  labels: Partial<FieldLabels>;
}) {
  const t = useTranslations("vignettes");
  const [stars, setStars] = useState<string>(ALL);
  const hash = useSyncExternalStore(subscribe, currentHash, serverHash);
  const everyTile = useMemo(() => groups.flatMap((group) => group.tiles), [groups]);
  const openId = openTileId(hash, everyTile);
  const open = everyTile.find((tile) => tile.id === openId) ?? null;
  const wanted = stars === ALL ? null : Number(stars);
  const origin = useRef<OpenOrigin>("direct");
  useEffect(() => {
    if (openId === null) origin.current = "direct";
  }, [openId]);
  const openTile = useCallback((id: string) => {
    origin.current = "pushed";
    writeHash(id);
  }, []);
  const close = useCallback(() => leaveTile(origin.current), []);

  return (
    <div className="flex flex-col gap-5">
      <Segmented
        legend={t("filterStars")}
        options={[
          { value: ALL, label: t("allStars") },
          ...STAR_LEVELS.map((level) => ({ value: String(level), label: t("starsShort", { count: level }) })),
        ]}
        value={stars}
        onChange={setStars}
      />
      {groups.map((group) => {
        const tiles = filterTiles(group.tiles, wanted);
        if (tiles.length === 0) return null;
        return (
          <section key={group.id} id={group.id} aria-labelledby={`${group.id}-title`}>
            <h2 id={`${group.id}-title`} className="text-subhead">
              {group.title}
              <span className="ms-2 text-fine font-bold text-muted tabular-nums">{tiles.length}</span>
            </h2>
            <ul className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
              {tiles.map((tile) => (
                <li key={tile.id} className="min-w-0">
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    onClick={() => openTile(tile.id)}
                    className="panel flex h-full min-h-24 w-full cursor-pointer flex-col items-start justify-between gap-2 text-start transition-transform duration-150 hover:-translate-y-0.5"
                  >
                    <span className="flex max-w-full flex-col gap-1">
                      <Tags tile={tile} />
                      <span className="max-w-full font-display text-base font-extrabold [overflow-wrap:anywhere] hyphens-auto text-ink">{tile.name}</span>
                    </span>
                    <span className="flex w-full min-w-0 items-center justify-between gap-2 text-fine text-muted">
                      <Stars count={tile.stars} />
                      <span className="tabular-nums">{tile.size}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {open && <TileDialog key={open.id} tile={open} labels={labels} onClose={close} />}
    </div>
  );
}
