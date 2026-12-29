"use client";

import { RotateCcw, X } from "lucide-react";
import { pieceHref } from "@/app/components/character/PiecePicker";
import { Button, IconTile } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import type { CharacterPiece } from "@/lib/character";
import { totalFor } from "@/lib/piece-offers";
import { StudioDialog } from "./StudioDialog";
import { usePieceOffers, useStudio, useStudioNames } from "./studio-context";

export function WearingList({ pieces }: { pieces: readonly CharacterPiece[] }) {
  const { wardrobe, person, offers, wearer, toggle } = useStudio();
  const { t, pieceLabel } = useStudioNames();
  const where = usePieceOffers();
  if (pieces.length === 0) {
    return <p className="text-small">{person ? t("wearing.empty", { name: person.name }) : t("wearing.emptyYou")}</p>;
  }
  const total = totalFor(offers, wearer, pieces.map((piece) => piece.id));
  const amounts = total.lines.map((line) => t("offers.amount", line));
  return (
    <>
      <ul>
        {pieces.map((piece) => {
          const name = pieceLabel(piece);
          const href = pieceHref(piece, wardrobe);
          return (
            <li key={piece.id} className="flex items-center gap-3 border-b border-line py-2">
              <IconTile entity={{ id: piece.ref, kind: "clothing", icon: wardrobe[piece.id]?.icon }} size="md" />
              <span className="min-w-0 flex-1">
                {href ? (
                  <Link href={href} className="link inline-flex min-h-6 items-center text-small font-bold break-words">
                    {name}
                  </Link>
                ) : (
                  <span className="block text-small font-bold break-words">{name}</span>
                )}
                <span className="block text-fine text-muted">{where.own(piece.id) ?? where.unknown}</span>
              </span>
              <button
                type="button"
                aria-label={t("takeOff", { name })}
                title={t("takeOff", { name })}
                onClick={() => toggle({ kind: "piece", id: piece.id })}
                className="inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-ctl border border-line-strong bg-chip text-ink transition-colors duration-150 hover:border-line-strong"
              >
                <X aria-hidden className="size-4" strokeWidth={2.75} />
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-small text-muted">
        {person ? t("wearing.rest", { name: person.name }) : t("wearing.restYou")}
      </p>
      {amounts.length > 0 && (
        <div className="mt-3 text-small font-extrabold">
          <p>{t("wearing.total", { amount: amounts[0] })}</p>
          {amounts.slice(1).map((amount) => (
            <p key={amount}>{amount}</p>
          ))}
          {total.missing > 0 && (
            <p className="mt-0.5 text-fine font-bold text-muted">{t("wearing.missing", { count: total.missing })}</p>
          )}
        </div>
      )}
    </>
  );
}

export function WearingSheet({
  pieces,
  onReset,
  onClose,
}: {
  pieces: readonly CharacterPiece[];
  onReset: () => void;
  onClose: () => void;
}) {
  const { person } = useStudio();
  const { t } = useStudioNames();
  return (
    <StudioDialog
      title={person ? t("wearing.title", { name: person.name }) : t("wearingTitle")}
      onClose={onClose}
      footer={
        <Button variant="secondary" onClick={onReset}>
          <RotateCcw aria-hidden className="size-4" strokeWidth={2.5} />
          {t("resetOutfit")}
        </Button>
      }
    >
      <WearingList pieces={pieces} />
    </StudioDialog>
  );
}
