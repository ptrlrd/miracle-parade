"use client";

import { ArrowRight, RotateCcw, X } from "lucide-react";
import { pieceHref } from "@/app/components/character/PiecePicker";
import { Button, IconTile } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { isOptional, knownPicks, STARTER_PIECE_IDS } from "@/lib/character";
import { StudioDialog } from "./StudioDialog";
import { useStudio, useStudioNames } from "./studio-context";

const ROW_BUTTON =
  "inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-ctl border border-line-strong bg-chip px-3 text-fine font-extrabold text-ink transition-colors duration-150 hover:border-line-strong";

export function WearingSheet({ onClose }: { onClose: () => void }) {
  const { manifest, wardrobe, worn, state, send, goTo, announce } = useStudio();
  const { t, slotLabel, pieceLabel } = useStudioNames();
  const picks = knownPicks(manifest, state.look.pieces);
  return (
    <StudioDialog
      title={t("wearingTitle")}
      onClose={onClose}
      footer={
        <Button
          variant="secondary"
          onClick={() => {
            send({ type: "reset" });
            onClose();
          }}
        >
          <RotateCcw aria-hidden className="size-4" strokeWidth={2.5} />
          {t("resetOutfit")}
        </Button>
      }
    >
      <ul>
        {worn.map((piece) => {
          const name = pieceLabel(piece);
          const slot = slotLabel(piece.slot);
          const href = pieceHref(piece, wardrobe);
          const chosen = picks[piece.slot] === piece.id;
          const starter = !chosen && (piece.starter || STARTER_PIECE_IDS.includes(piece.id));
          const removable = isOptional(manifest, piece.slot) && chosen;
          return (
            <li
              key={piece.id}
              className="flex items-center gap-3 border-b border-line py-2.5 last:border-b-0"
            >
              <IconTile entity={{ id: piece.ref, kind: "clothing", icon: wardrobe[piece.id]?.icon }} size="md" />
              <span className="min-w-0 flex-1">
                {href ? (
                  <Link href={href} className="link inline-flex items-center gap-1 text-small break-words">
                    {name}
                    <ArrowRight aria-hidden className="size-3.5 flex-none" strokeWidth={2.5} />
                  </Link>
                ) : (
                  <span className="block text-small font-bold break-words">{name}</span>
                )}
                <span className="flex flex-wrap items-center gap-1.5 text-micro text-muted">
                  {slot}
                  {starter && (
                    <span title={t("starterNote")} className="rounded-ctl border border-line-strong bg-chip px-1.5 font-extrabold text-ink">
                      {t("starterTag")}
                    </span>
                  )}
                </span>
              </span>
              <span className="flex flex-none items-center gap-1.5">
                <button
                  type="button"
                  aria-label={t("change", { slot })}
                  title={t("change", { slot })}
                  onClick={() => {
                    goTo(piece.slot);
                    onClose();
                  }}
                  className={ROW_BUTTON}
                >
                  {t("changeShort")}
                </button>
                {removable && (
                  <button
                    type="button"
                    aria-label={t("takeOff", { name })}
                    title={t("takeOff", { name })}
                    onClick={() => {
                      send({ type: "takeOff", slot: piece.slot });
                      announce(t("a11y.tookOff", { name }));
                    }}
                    className="inline-flex size-11 cursor-pointer items-center justify-center rounded-ctl border border-line-strong bg-chip text-ink transition-colors duration-150 hover:border-line-strong"
                  >
                    <X aria-hidden className="size-4" strokeWidth={2.75} />
                  </button>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </StudioDialog>
  );
}
