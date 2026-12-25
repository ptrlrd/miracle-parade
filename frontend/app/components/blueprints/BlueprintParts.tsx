"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { Check, Copy, Heart, Images, MessageCircle, Puzzle } from "lucide-react";
import { DrawnIcon } from "@/app/components/icons/ArtMark";
import { copyText } from "@/app/components/tools/FriendBoard";
import { IconTile, Tag, buttonClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { PIECE_KINDS, postPicture, previewPieces, type Blueprint, type BlueprintPiece } from "@/lib/blueprints";
import { cn } from "@/lib/cn";
import { entityHref } from "@/lib/entity-links";
import { artSource } from "@/lib/placeholder-art";
import { loadSearchIndex, type IndexEntry } from "@/lib/search-index";

const COPIED_MS = 2000;
const pieceMaps = new Map<string, Promise<Map<string, IndexEntry>>>();

function loadPieceMap(locale: string): Promise<Map<string, IndexEntry>> {
  const known = pieceMaps.get(locale);
  if (known) return known;
  const kinds: readonly string[] = [...PIECE_KINDS, "clothing", "neighbor"];
  const pending = loadSearchIndex(locale).then(
    (index) =>
      new Map(
        index
          .filter((item) => kinds.includes(item.entry.kind))
          .map((item) => [item.entry.id, item.entry] as const),
      ),
  );
  pending.catch(() => pieceMaps.delete(locale));
  pieceMaps.set(locale, pending);
  return pending;
}

export type PieceIndex = ReadonlyMap<string, IndexEntry>;

const NO_PIECES: PieceIndex = new Map();

export interface PieceLookup {
  index: PieceIndex | null;
  failed: boolean;
  retry: () => void;
}

export function usePieceLookup(): PieceLookup {
  const locale = useLocale();
  const [round, setRound] = useState(0);
  const [loaded, setLoaded] = useState<{ locale: string; round: number; index: PieceIndex | null } | null>(null);

  useEffect(() => {
    let current = true;
    loadPieceMap(locale)
      .then((index) => {
        if (current) setLoaded({ locale, round, index });
      })
      .catch(() => {
        if (current) setLoaded({ locale, round, index: null });
      });
    return () => {
      current = false;
    };
  }, [locale, round]);

  const retry = useCallback(() => setRound((now) => now + 1), []);
  const answered = loaded?.locale === locale && loaded.round === round ? loaded : null;
  return { index: answered?.index ?? null, failed: answered !== null && answered.index === null, retry };
}

export function usePieceIndex(): PieceIndex | null {
  const { index, failed } = usePieceLookup();
  return failed ? NO_PIECES : index;
}

export function pieceHref(entry: IndexEntry): string {
  return entityHref({ kind: entry.kind, slug: entry.slug });
}

export function useSharedDay(): (date: string) => string {
  const format = useSiteFormatter();
  return (date) =>
    format.dateTime(new Date(`${date}T00:00:00Z`), {
      year: "numeric",
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
}

export function CopyBlueprintCode({ code, className }: { code: string; className?: string }) {
  const t = useTranslations("blueprints");
  const fb = useTranslations("friendBoard");
  const [copied, setCopied] = useState(false);

  async function copy() {
    const done = await copyText(code);
    setCopied(done);
    if (done) window.setTimeout(() => setCopied(false), COPIED_MS);
  }

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={t("copy", { code })}
      className={cn(buttonClasses({ variant: "secondary", size: "sm" }), "min-h-11 max-w-full", className)}
    >
      {copied ? (
        <Check aria-hidden className="size-4 flex-none" strokeWidth={3} />
      ) : (
        <Copy aria-hidden className="size-4 flex-none" strokeWidth={2.6} />
      )}
      <span className="min-w-0 truncate tracking-wide tabular-nums">{code}</span>
      <span role="status" className={copied ? "text-fine" : "sr-only"}>
        {copied ? fb("copied") : ""}
      </span>
    </button>
  );
}

export function BlueprintPicture({
  image,
  title,
  large = false,
  className,
}: {
  image: Blueprint["image"];
  title: string;
  large?: boolean;
  className?: string;
}) {
  const t = useTranslations("blueprints");
  if (!image) {
    return (
      <span
        className={cn(
          "blueprint-sketch flex aspect-[16/10] w-full flex-col items-center justify-center gap-1.5 overflow-hidden rounded-ctl border-[3px] border-dashed border-line-strong text-muted",
          className,
        )}
      >
        <DrawnIcon name="blueprint" className={large ? "size-20" : "size-12"} />
        <span className="text-fine font-bold">{t("noPicture")}</span>
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={large ? image.large : image.small}
      alt={t("pictureOf", { title })}
      width={large ? 1600 : 640}
      height={large ? 1000 : 400}
      loading={large ? "eager" : "lazy"}
      decoding="async"
      className={cn(
        "aspect-[16/10] w-full rounded-ctl border border-line bg-panel-edge object-cover",
        className,
      )}
    />
  );
}

export function PieceIcon({
  piece,
  entry,
  size = "sm",
  lookedUp = true,
}: {
  piece: BlueprintPiece;
  entry: IndexEntry | undefined;
  size?: "sm" | "md";
  lookedUp?: boolean;
}) {
  const t = useTranslations("blueprints");
  return (
    <span className="relative inline-flex flex-none" title={entry?.name}>
      <IconTile entity={entry ? artSource(entry) : undefined} size={size} label={entry?.name} />
      <span className="absolute -right-1 -bottom-1 rounded-ctl bg-paper px-1 text-micro leading-4 font-extrabold text-ink tabular-nums ring-2 ring-line">
        {t("qty", { qty: piece.qty })}
      </span>
      {!entry && lookedUp && <span className="sr-only">{t("unknownPiece")}</span>}
    </span>
  );
}

export function PieceStrip({ pieces, index }: { pieces: readonly BlueprintPiece[]; index: PieceIndex | null }) {
  const t = useTranslations("blueprints");
  const { shown, more } = previewPieces(pieces);
  const lookedUp = index !== null && index.size > 0;
  if (pieces.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-x-2 gap-y-2 pr-1 pb-1" aria-label={t("piecesLabel")}>
      {shown.map((piece) => {
        const entry = index?.get(piece.ref);
        return (
          <li key={piece.ref}>
            <PieceIcon piece={piece} entry={entry} lookedUp={lookedUp} />
            {entry && (
              <span className="sr-only">
                {entry.name} {t("qty", { qty: piece.qty })}
              </span>
            )}
          </li>
        );
      })}
      {more > 0 && (
        <li className="flex size-9 items-center justify-center rounded-[0.625rem] border border-line-strong bg-chip text-fine font-extrabold text-ink tabular-nums">
          <span aria-hidden>{t("morePieces", { count: more })}</span>
          <span className="sr-only">{t("morePiecesLabel", { count: more })}</span>
        </li>
      )}
    </ul>
  );
}

export function BlueprintTagList({
  blueprint,
  placeNames,
  styleNames,
}: {
  blueprint: Blueprint;
  placeNames: ReadonlyMap<number, string>;
  styleNames: ReadonlyMap<number, string>;
}) {
  const places = blueprint.placeTags.flatMap((id) => (placeNames.has(id) ? [placeNames.get(id)!] : []));
  const styles = blueprint.styleTags.flatMap((id) => (styleNames.has(id) ? [styleNames.get(id)!] : []));
  if (places.length + styles.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {places.map((name) => (
        <span
          key={`p-${name}`}
          className="inline-flex items-center rounded-ctl border border-line bg-raise px-2.5 py-px text-fine font-extrabold whitespace-nowrap text-ink"
        >
          {name}
        </span>
      ))}
      {styles.map((name) => (
        <Tag key={`s-${name}`}>{name}</Tag>
      ))}
    </div>
  );
}

export function BlueprintCard({
  blueprint,
  placeNames,
  styleNames,
  index,
  mine = false,
}: {
  blueprint: Blueprint;
  placeNames: ReadonlyMap<number, string>;
  styleNames: ReadonlyMap<number, string>;
  index: PieceIndex | null;
  mine?: boolean;
}) {
  const t = useTranslations("blueprints");
  const social = useTranslations("blueprintSocial");
  const fb = useTranslations("friendBoard");
  const serverName = useTranslations("server.short");
  const day = useSharedDay();
  const href = `/minicorner/${blueprint.id}`;

  return (
    <article className="tile flex h-full min-w-0 flex-col gap-2.5 p-2.5 sm:p-3">
      <Link href={href} className="block rounded-ctl" tabIndex={-1} aria-hidden>
        <BlueprintPicture image={postPicture(blueprint)} title={blueprint.title} />
      </Link>
      <div className="flex min-w-0 flex-col gap-2 px-0.5">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <h3 className="min-w-0 text-subhead break-words">
            <Link href={href} className="text-ink hover:underline">
              {blueprint.title}
            </Link>
          </h3>
          {mine && <span className="text-fine font-bold text-muted">{fb("mine")}</span>}
        </div>
        {blueprint.by && (
          <p className="-mt-1 truncate text-fine text-muted">
            {social.rich("by", {
              name: () => (
                <Link href={`/minicorner/creators/${blueprint.by!.handle}`} className="link font-bold">
                  {blueprint.by!.name}
                </Link>
              ),
            })}
          </p>
        )}
        <BlueprintTagList blueprint={blueprint} placeNames={placeNames} styleNames={styleNames} />
        <PieceStrip pieces={blueprint.pieces} index={index} />
      </div>
      <div className="mt-auto flex flex-col gap-2 px-0.5">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-fine text-muted">
          <span className="inline-flex items-center gap-1 font-bold text-ink tabular-nums">
            <Heart aria-hidden className="size-4" strokeWidth={2.4} />
            {t("likes", { count: blueprint.likes })}
          </span>
          {blueprint.comments > 0 && (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <MessageCircle aria-hidden className="size-4" strokeWidth={2.4} />
              {social("commentCount", { count: blueprint.comments })}
            </span>
          )}
          {blueprint.images.length > 1 && (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Images aria-hidden className="size-4" strokeWidth={2.4} />
              {blueprint.images.length}
            </span>
          )}
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Puzzle aria-hidden className="size-4" strokeWidth={2.4} />
            {t("pieces", { count: blueprint.pieceCount })}
          </span>
          {blueprint.server && <span>{serverName(blueprint.server)}</span>}
          <span>{t("shared", { date: day(blueprint.sharedOn) })}</span>
        </p>
        {blueprint.code && <CopyBlueprintCode code={blueprint.code} className="self-start" />}
      </div>
    </article>
  );
}
