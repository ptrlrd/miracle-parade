"use client";

import type { ReactNode } from "react";
import { Check, Info } from "lucide-react";
import { IconTile } from "@/app/components/ui";
import type { CharacterPiece } from "@/lib/character";
import { cn } from "@/lib/cn";
import { useStudio, useStudioNames } from "./studio-context";
import { cardButton, moveAlongRow } from "./studio-ui";

export function WornMark() {
  return (
    <span
      aria-hidden
      className="absolute top-2 left-2 z-10 grid size-6 place-items-center rounded-full border-2 border-paper bg-action text-action-ink"
    >
      <Check className="size-3.5" strokeWidth={3.5} />
    </span>
  );
}

export function DetailsButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="absolute top-1 right-1 z-10 grid size-11 cursor-pointer place-items-center rounded-full text-ink before:absolute before:inset-1.5 before:rounded-full before:border-2 before:border-line before:bg-chip before:transition-colors before:duration-150 hover:before:border-line-strong"
    >
      <Info aria-hidden className="relative size-[1.125rem]" strokeWidth={2.5} />
    </button>
  );
}

export function PieceCard({
  piece,
  worn,
  withSlot = false,
}: {
  piece: CharacterPiece;
  worn: boolean;
  withSlot?: boolean;
}) {
  const { send, wardrobe, openDialog, announce } = useStudio();
  const { t, slotLabel, pieceLabel } = useStudioNames();
  const name = pieceLabel(piece);
  return (
    <li className="relative min-w-0">
      <button
        type="button"
        aria-pressed={worn}
        onClick={() => {
          if (worn) return;
          send({ type: "wear", id: piece.id });
          announce(t("a11y.nowWearing", { name }));
        }}
        className={cardButton(worn)}
      >
        {worn && <WornMark />}
        <IconTile
          entity={{ id: piece.ref, kind: "clothing", icon: wardrobe[piece.id]?.icon }}
          size="fill"
          className="border-paper"
        />
        <span className="mt-1.5 line-clamp-2 px-0.5 text-fine leading-tight font-extrabold break-words">
          {name}
        </span>
        <span className="mt-auto truncate px-0.5 pt-0.5 text-micro text-muted">
          {withSlot ? t("details.idLine", { slot: slotLabel(piece.slot), id: piece.id }) : t("details.idShort", { id: piece.id })}
        </span>
      </button>
      <DetailsButton
        label={t("details.openFor", { name })}
        onClick={() => openDialog({ name: "piece", id: piece.id })}
      />
    </li>
  );
}

export function NoneCard({ slot, empty }: { slot: string; empty: boolean }) {
  const { send } = useStudio();
  const { t } = useStudioNames();
  return (
    <li className="relative min-w-0">
      <button
        type="button"
        aria-pressed={empty}
        onClick={() => send({ type: "takeOff", slot })}
        className={cardButton(empty)}
      >
        {empty && <WornMark />}
        <IconTile size="fill" className="block" />
        <span className="mt-1.5 px-0.5 text-fine font-extrabold">{t("none")}</span>
      </button>
    </li>
  );
}

export type CardSize = "set" | "piece";

export function CardGrid({
  children,
  row = false,
  size = "piece",
  label,
  narrow = false,
  className,
}: {
  children: ReactNode;
  row?: boolean;
  size?: CardSize;
  label?: string;
  narrow?: boolean;
  className?: string;
}) {
  if (row) {
    return (
      <ul
        aria-label={label}
        onKeyDown={moveAlongRow}
        className={cn(
          "studio-row -mx-3.5 flex snap-x snap-mandatory scroll-px-3.5 gap-2 overflow-x-auto overscroll-x-contain px-3.5 pt-0.5 pb-1.5 sm:-mx-[1.625rem] sm:scroll-px-[1.625rem] sm:px-[1.625rem]",
          size === "set" ? "studio-row-sets" : "studio-row-pieces",
          className,
        )}
      >
        {children}
      </ul>
    );
  }
  return (
    <ul
      aria-label={label}
      className={cn(
        "studio-cards grid grid-cols-3 gap-2",
        narrow ? "md:grid-cols-3" : "md:grid-cols-4 lg:grid-cols-3 2xl:grid-cols-4",
        className,
      )}
    >
      {children}
    </ul>
  );
}
