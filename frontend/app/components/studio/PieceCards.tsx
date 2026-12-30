"use client";

import { useRef, type ReactNode } from "react";
import { Check, Info, LoaderCircle } from "lucide-react";
import { IconTile } from "@/app/components/ui";
import type { CharacterPiece } from "@/lib/character";
import { cn } from "@/lib/cn";
import { useStudio, useStudioNames } from "./studio-context";
import { cardButton, useGridKeys } from "./studio-ui";

export function WornMark({ pending = false }: { pending?: boolean }) {
  const Icon = pending ? LoaderCircle : Check;
  return (
    <span
      aria-hidden
      data-mark={pending ? "pending" : "worn"}
      className="absolute top-1.5 left-1.5 z-lift grid size-6 place-items-center rounded-ctl border border-line bg-action text-action-ink"
    >
      <Icon className={cn("size-3.5", pending && "animate-spin")} strokeWidth={3.5} />
    </span>
  );
}

export function DetailsButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      data-card-info
      aria-label={label}
      title={label}
      onClick={onClick}
      className="absolute top-0 right-0 z-lift grid size-11 cursor-pointer place-items-center rounded-ctl text-ink before:absolute before:inset-1.5 before:rounded-ctl before:border-2 before:border-line before:bg-chip before:transition-colors before:duration-150 hover:before:border-line-strong"
    >
      <Info aria-hidden className="relative size-[1.125rem]" strokeWidth={2.5} />
    </button>
  );
}

export function PieceCard({ piece, worn }: { piece: CharacterPiece; worn: boolean }) {
  const { toggle, pending, wardrobe, openDialog } = useStudio();
  const { t, pieceLabel } = useStudioNames();
  const name = pieceLabel(piece);
  const waiting = worn && pending.has(piece.id);
  return (
    <li className="relative min-w-0">
      <button
        type="button"
        data-card
        aria-pressed={worn}
        aria-busy={waiting || undefined}
        onClick={() => toggle({ kind: "piece", id: piece.id })}
        className={cardButton(worn)}
      >
        {worn && <WornMark pending={waiting} />}
        <IconTile
          entity={{ id: piece.ref, kind: "clothing", icon: wardrobe[piece.id]?.icon }}
          size="fill"
          className="border-paper"
        />
        <span className="mt-1 line-clamp-2 px-0.5 text-fine leading-tight font-extrabold break-words">
          {name}
        </span>
      </button>
      {worn && (
        <DetailsButton
          label={t("details.openFor", { name })}
          onClick={() => openDialog({ name: "piece", id: piece.id })}
        />
      )}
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
        data-card
        aria-pressed={empty}
        onClick={() => send({ type: "takeOff", slot })}
        className={cardButton(empty)}
      >
        {empty && <WornMark />}
        <IconTile size="fill" className="block" />
        <span className="mt-1 px-0.5 text-fine font-extrabold">{t("none")}</span>
      </button>
    </li>
  );
}

export function CardGrid({
  children,
  label,
  narrow = false,
  className,
}: {
  children: ReactNode;
  label?: string;
  narrow?: boolean;
  className?: string;
}) {
  const list = useRef<HTMLUListElement>(null);
  const keys = useGridKeys(list);
  return (
    <ul
      ref={list}
      aria-label={label}
      {...keys}
      className={cn(
        "studio-cards grid grid-cols-3 gap-2 sm:grid-cols-4",
        narrow ? "md:grid-cols-3" : "md:grid-cols-5 lg:grid-cols-4",
        className,
      )}
    >
      {children}
    </ul>
  );
}
