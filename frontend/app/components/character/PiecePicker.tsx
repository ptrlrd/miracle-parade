"use client";

import { Ban } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { IconTile } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import type { CharacterPiece, CharacterSkin } from "@/lib/character";
import { cn } from "@/lib/cn";
import { localize } from "@/lib/localize";

export interface WardrobeEntry {
  name: string;
  slug: string;
  icon?: string;
}

export type Wardrobe = Readonly<Record<string, WardrobeEntry>>;

export function pieceName(piece: CharacterPiece, wardrobe: Wardrobe, locale: Locale): string {
  return wardrobe[piece.id]?.name ?? localize(piece.name, locale);
}

export function pieceHref(piece: CharacterPiece, wardrobe: Wardrobe): string | null {
  const entry = wardrobe[piece.id];
  return entry ? `/clothing/${encodeURIComponent(entry.slug)}` : null;
}

function tileButton(active: boolean): string {
  return cn(
    "block w-full cursor-pointer rounded-ctl border-2 p-1 transition-colors duration-150",
    active ? "border-action-press bg-action" : "border-transparent hover:border-line-strong",
  );
}

export function PieceGrid({
  pieces,
  worn,
  wardrobe,
  onPick,
  onClear,
}: {
  pieces: CharacterPiece[];
  worn: number | undefined;
  wardrobe: Wardrobe;
  onPick: (id: number) => void;
  onClear?: () => void;
}) {
  const t = useTranslations("studio");
  const locale = useLocale() as Locale;
  return (
    <ul className="grid grid-cols-4 gap-x-1.5 gap-y-2.5 text-center text-micro leading-[1.15] font-bold sm:grid-cols-6 xl:grid-cols-8">
      {onClear && (
        <li className="min-w-0">
          <button
            type="button"
            aria-pressed={worn === undefined}
            onClick={onClear}
            className={tileButton(worn === undefined)}
          >
            <IconTile size="fill" className="block" />
            <span className="sr-only">{t("none")}</span>
          </button>
          <span aria-hidden className="mt-1 block text-muted">
            {t("none")}
          </span>
        </li>
      )}
      {pieces.map((piece) => {
        const name = pieceName(piece, wardrobe, locale);
        const href = pieceHref(piece, wardrobe);
        return (
          <li key={piece.id} className="min-w-0">
            <button
              type="button"
              aria-pressed={worn === piece.id}
              aria-label={name}
              onClick={() => onPick(piece.id)}
              className={tileButton(worn === piece.id)}
            >
              <IconTile
                entity={{ id: piece.ref, kind: "clothing", icon: wardrobe[piece.id]?.icon }}
                size="fill"
              />
            </button>
            <span className="mt-1 line-clamp-2 break-words">
              {href ? (
                <Link href={href} className="link">
                  {name}
                </Link>
              ) : (
                name
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function SwatchPicker({
  swatches,
  chosen,
  onPick,
  label,
  ownLabel,
  compact = false,
}: {
  swatches: CharacterSkin[];
  chosen: string | null;
  onPick: (id: string | null) => void;
  label: string;
  ownLabel?: string;
  compact?: boolean;
}) {
  const locale = useLocale() as Locale;
  const swatch = (active: boolean) =>
    cn(
      "grid cursor-pointer place-items-center rounded-full border-[3px] p-0.5 transition-colors duration-150",
      compact ? "size-8" : "size-10",
      active ? "border-ink" : "border-line hover:border-line-strong",
    );
  return (
    <ul aria-label={label} className={cn("flex flex-wrap", compact ? "gap-1.5" : "gap-2")}>
      {ownLabel && (
        <li>
          <button
            type="button"
            aria-pressed={chosen === null}
            aria-label={ownLabel}
            title={ownLabel}
            onClick={() => onPick(null)}
            className={swatch(chosen === null)}
          >
            <Ban aria-hidden className="size-full text-muted" strokeWidth={1.75} />
          </button>
        </li>
      )}
      {swatches.map((entry) => (
        <li key={entry.id}>
          <button
            type="button"
            aria-pressed={chosen === entry.id}
            aria-label={localize(entry.name, locale)}
            title={localize(entry.name, locale)}
            onClick={() => onPick(entry.id)}
            className={swatch(chosen === entry.id)}
          >
            <span className="block size-full rounded-full" style={{ background: entry.color }} />
          </button>
        </li>
      ))}
    </ul>
  );
}
