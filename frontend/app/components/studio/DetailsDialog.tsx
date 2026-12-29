"use client";

import { Sparkles } from "lucide-react";
import { pieceHref } from "@/app/components/character/PiecePicker";
import { Button, IconTile, buttonClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import type { CharacterManifest, CharacterPiece } from "@/lib/character";
import { showOffAction } from "@/lib/character-actions";
import { SetPicture } from "./SetGrid";
import { StudioDialog } from "./StudioDialog";
import { usePieceOffers, useStudio, useStudioNames } from "./studio-context";

export function replacedSlots(manifest: CharacterManifest, piece: CharacterPiece): string[] {
  const slots = new Set(piece.blocks);
  if (piece.gameSlots.length > 0) {
    const bySlot = new Map<string, CharacterPiece[]>();
    for (const other of Object.values(manifest.pieces)) {
      if (other.starter || other.slot === piece.slot || slots.has(other.slot)) continue;
      bySlot.set(other.slot, [...(bySlot.get(other.slot) ?? []), other]);
    }
    for (const [slot, pieces] of bySlot) {
      if (pieces.every((other) => other.gameSlots.some((gameSlot) => piece.gameSlots.includes(gameSlot)))) {
        slots.add(slot);
      }
    }
  }
  return manifest.slots.map((slot) => slot.id).filter((slot) => slots.has(slot));
}

export function SetDetails({ slug, onClose }: { slug: string; onClose: () => void }) {
  const { manifest, wardrobe, toggle } = useStudio();
  const { t, setLabel, setSize, pieceLabel } = useStudioNames();
  const where = usePieceOffers();
  const set = manifest.sets.find((entry) => entry.slug === slug);
  if (!set) return null;
  return (
    <StudioDialog
      title={setLabel(set)}
      onClose={onClose}
      footer={
        <>
          <Button
            onClick={() => {
              toggle({ kind: "set", slug });
              onClose();
            }}
          >
            {t("details.takeOff")}
          </Button>
          <Link href={`/outfit-sets/${encodeURIComponent(slug)}`} className={buttonClasses({ variant: "secondary" })}>
            {t("details.setPage")}
          </Link>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-[11rem_minmax(0,1fr)]">
        <SetPicture set={set} className="max-sm:mx-auto max-sm:max-w-32" />
        <div className="min-w-0">
          <h3 className="text-fine font-extrabold text-muted">
            {t("details.pieces")} · {setSize(set)}
          </h3>
          <ul className="mt-1.5">
            {set.pieces.map((id) => {
              const piece = manifest.pieces[String(id)];
              if (!piece) return null;
              const href = pieceHref(piece, wardrobe);
              const label = pieceLabel(piece);
              return (
                <li key={id} className="flex min-h-12 items-center gap-3 border-b border-line py-1.5 last:border-b-0">
                  <IconTile entity={{ id: piece.ref, kind: "clothing", icon: wardrobe[id]?.icon }} size="md" />
                  <span className="min-w-0 flex-1">
                    {href ? (
                      <Link href={href} className="link block text-small break-words">
                        {label}
                      </Link>
                    ) : (
                      <span className="block text-small font-bold break-words">{label}</span>
                    )}
                    <span className="block text-fine text-muted">{where.own(id) ?? where.unknown}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </StudioDialog>
  );
}

export function PieceWhere({ id }: { id: number }) {
  const { t } = useStudioNames();
  const where = usePieceOffers();
  const yourself = where.yourself(id);
  return (
    <>
      <h3 className="text-small font-extrabold">{t("details.whereTitle")}</h3>
      <p className="mt-0.5 text-small">{where.own(id) ?? where.unknown}</p>
      {yourself && <p className="mt-0.5 text-small text-muted">{yourself}</p>}
    </>
  );
}

export function PieceDetails({ id, onClose }: { id: number; onClose: () => void }) {
  const { manifest, wardrobe, send, toggle, index } = useStudio();
  const { t, locale, pieceLabel, slotLabel } = useStudioNames();
  const piece = manifest.pieces[String(id)];
  if (!piece) return null;
  const href = pieceHref(piece, wardrobe);
  const replaced = replacedSlots(manifest, piece).map(slotLabel);
  const showOff = index ? showOffAction(index, piece.slot) : null;
  const list = new Intl.ListFormat(locale, { style: "long", type: "conjunction" });
  return (
    <StudioDialog
      title={pieceLabel(piece)}
      onClose={onClose}
      footer={
        <>
          <Button
            onClick={() => {
              toggle({ kind: "piece", id });
              onClose();
            }}
          >
            {t("details.takeOff")}
          </Button>
          {href && (
            <Link href={href} className={buttonClasses({ variant: "secondary" })}>
              {t("details.seeWiki")}
            </Link>
          )}
          {showOff && (
            <Button
              variant="quiet"
              onClick={() => {
                send({ type: "action", id: showOff.id });
                onClose();
              }}
            >
              <Sparkles aria-hidden className="size-4" strokeWidth={2.5} />
              {t("details.showOff")}
            </Button>
          )}
        </>
      }
    >
      <div className="flex items-start gap-4">
        <IconTile entity={{ id: piece.ref, kind: "clothing", icon: wardrobe[id]?.icon }} size="xl" />
        <div className="min-w-0 flex-1">
          <PieceWhere id={id} />
          {replaced.length > 0 && (
            <p className="mt-3 text-fine text-muted">{t("details.replaces", { slots: list.format(replaced) })}</p>
          )}
          <p className="mt-1 text-fine text-muted">{t("details.idLine", { slot: slotLabel(piece.slot), id })}</p>
        </div>
      </div>
    </StudioDialog>
  );
}
