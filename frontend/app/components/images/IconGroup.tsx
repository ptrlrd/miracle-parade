"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Download } from "lucide-react";
import { TextInput, chipClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { iconTile, type IconEntry, type IconTile } from "@/lib/image-gallery";
import { normalizeQuery } from "@/lib/search-index";
import { PUBLIC_API_URL } from "@/lib/site";
import type { EntityKind } from "@/types/game-data";

type Load =
  | { status: "idle" | "loading" | "failed" }
  | { status: "ready"; tiles: IconTile[] };

const DRAWER_GROUP = "image-icon-groups";
const PAGE = 120;
const SEARCH_FROM = 24;

function Tile({ tile, downloadLabel }: { tile: IconTile; downloadLabel: string }) {
  const picture = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={tile.url}
      alt=""
      width={100}
      height={100}
      loading="lazy"
      decoding="async"
      className="size-16 object-contain"
    />
  );
  const name = <span className="w-full text-small font-bold text-ink break-words">{tile.name}</span>;
  return (
    <li className="panel flex min-w-0 flex-col items-center p-0 text-center">
      {tile.href ? (
        <Link
          href={tile.href}
          className="flex w-full flex-1 flex-col items-center gap-1 rounded-t-[inherit] px-2.5 pt-2.5 pb-1 hover:underline"
        >
          {picture}
          {name}
        </Link>
      ) : (
        <span className="flex w-full flex-1 flex-col items-center gap-1 px-2.5 pt-2.5 pb-1">
          {picture}
          {name}
        </span>
      )}
      <a
        href={tile.image}
        download
        target="_blank"
        rel="noopener"
        aria-label={`${downloadLabel}: ${tile.name}`}
        className="link inline-flex min-h-11 w-full items-center justify-center gap-1.5 text-fine font-extrabold"
      >
        <Download className="size-4" strokeWidth={2.4} aria-hidden />
        {downloadLabel}
      </a>
    </li>
  );
}

export function IconGroup({
  kind,
  title,
  count,
  initial,
}: {
  kind: EntityKind;
  title: string;
  count: number;
  initial?: IconTile[];
}) {
  const t = useTranslations("images");
  const locale = useLocale();
  const [load, setLoad] = useState<Load>(
    initial ? { status: "ready", tiles: initial } : { status: "idle" },
  );
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);

  const fetchTiles = () => {
    if (load.status === "ready" || load.status === "loading") return;
    setLoad({ status: "loading" });
    const url = `${PUBLIC_API_URL}/v1/icons?lang=${encodeURIComponent(locale)}&group=${encodeURIComponent(kind)}`;
    fetch(url)
      .then((response) =>
        response.ok ? response.json() : Promise.reject(new Error("failed")),
      )
      .then((entries: IconEntry[]) =>
        setLoad({
          status: "ready",
          tiles: entries.filter((entry) => entry.page).map(iconTile),
        }),
      )
      .catch(() => setLoad({ status: "failed" }));
  };

  const tiles = load.status === "ready" ? load.tiles : null;
  const matches = useMemo(() => {
    const wanted = normalizeQuery(query);
    return (tiles ?? []).filter(
      (tile) => !wanted || normalizeQuery(tile.name).includes(wanted),
    );
  }, [tiles, query]);

  return (
    <details
      name={DRAWER_GROUP}
      open={Boolean(initial)}
      onToggle={(event) => {
        const drawer = event.currentTarget;
        if (!drawer.open) return;
        fetchTiles();
        for (const other of document.querySelectorAll<HTMLDetailsElement>(
          `details[name="${DRAWER_GROUP}"]`,
        )) {
          if (other !== drawer) other.open = false;
        }
      }}
      className="rounded-tile border-2 border-line bg-chip"
    >
      <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-4 font-display text-subhead font-extrabold text-ink">
        <span className="min-w-0 flex-1">{title}</span>
        <span className="text-small text-muted tabular-nums">
          {t("count", { count })}
        </span>
      </summary>
      <div className="flex flex-col gap-3 border-t-2 border-line p-3 sm:p-4">
        {load.status === "loading" || load.status === "idle" ? (
          <p className="text-muted">{t("loading")}</p>
        ) : load.status === "failed" ? (
          <p className="font-bold">{t("failed")}</p>
        ) : (
          <>
            {(tiles?.length ?? 0) >= SEARCH_FROM && (
              <label className="flex max-w-[28rem] flex-col gap-1 text-small font-extrabold">
                {t("search")}
                <TextInput
                  type="search"
                  value={query}
                  maxLength={60}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setShown(PAGE);
                  }}
                />
              </label>
            )}
            <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
              {matches.slice(0, shown).map((tile) => (
                <Tile key={tile.id} tile={tile} downloadLabel={t("download")} />
              ))}
            </ul>
            {matches.length > shown && (
              <button
                type="button"
                className={chipClasses({ roomy: true }) + " self-start"}
                onClick={() => setShown(shown + PAGE * 2)}
              >
                {t("more", { count: matches.length - shown })}
              </button>
            )}
          </>
        )}
      </div>
    </details>
  );
}
