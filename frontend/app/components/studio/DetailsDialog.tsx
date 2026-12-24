"use client";

import { ArrowRight, Sparkles } from "lucide-react";
import { pieceHref } from "@/app/components/character/PiecePicker";
import { Button, IconTile, buttonClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { knownPicks, type CharacterManifest, type CharacterPiece } from "@/lib/character";
import { showOffAction } from "@/lib/character-actions";
import { wearsExactly } from "@/lib/studio-state";
import { SetPicture } from "./SetGrid";
import { StudioDialog } from "./StudioDialog";
import { useStudio, useStudioNames } from "./studio-context";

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
  const { manifest, wardrobe, state, send, prefs, announce } = useStudio();
  const { t, setLabel, pieceLabel, slotLabel } = useStudioNames();
  const set = manifest.sets.find((entry) => entry.slug === slug);
  if (!set) return null;
  const name = setLabel(set);
  const worn = wearsExactly(manifest, state.look, set);
  return (
    <StudioDialog
      title={name}
      onClose={onClose}
      footer={
        <>
          <Button
            disabled={worn}
            onClick={() => {
              send({ type: "wearSet", slug, keepFeatures: prefs.setFeatures === "mine" });
              announce(t("a11y.nowWearing", { name }));
              onClose();
            }}
          >
            {worn ? t("details.wearing") : t("details.tryOn")}
          </Button>
          <Link href={`/outfit-sets/${encodeURIComponent(slug)}`} className={buttonClasses({ variant: "secondary" })}>
            {t("details.setPage")}
          </Link>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-[11rem_minmax(0,1fr)]">
        <SetPicture set={set} className="max-sm:mx-auto max-sm:max-w-44" />
        <div className="min-w-0">
          <h3 className="text-fine font-extrabold text-muted">
            {t("details.pieces")} · {t("pieceCount", { count: set.pieces.length })}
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
                    <span className="block text-micro text-muted">{slotLabel(piece.slot)}</span>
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

export function PieceDetails({ id, onClose }: { id: number; onClose: () => void }) {
  const { manifest, wardrobe, state, send, index, announce } = useStudio();
  const { t, locale, pieceLabel, slotLabel } = useStudioNames();
  const piece = manifest.pieces[String(id)];
  if (!piece) return null;
  const name = pieceLabel(piece);
  const href = pieceHref(piece, wardrobe);
  const worn = knownPicks(manifest, state.look.pieces)[piece.slot] === piece.id;
  const replaced = replacedSlots(manifest, piece).map(slotLabel);
  const showOff = index ? showOffAction(index, piece.slot) : null;
  const list = new Intl.ListFormat(locale, { style: "long", type: "conjunction" });
  const wear = () => {
    if (!worn) {
      send({ type: "wear", id: piece.id });
      announce(t("a11y.nowWearing", { name }));
    }
  };
  return (
    <StudioDialog
      title={name}
      onClose={onClose}
      footer={
        <>
          <Button
            disabled={worn}
            onClick={() => {
              wear();
              onClose();
            }}
          >
            {worn ? t("details.wearing") : t("details.tryOn")}
          </Button>
          {showOff && (
            <Button
              variant="secondary"
              onClick={() => {
                wear();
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
          <p className="text-small font-bold text-muted">{t("details.idLine", { slot: slotLabel(piece.slot), id })}</p>
          {replaced.length > 0 && (
            <p className="mt-1.5 text-small">{t("details.replaces", { slots: list.format(replaced) })}</p>
          )}
          {href && (
            <Link href={href} className="link mt-3 inline-flex items-center gap-1.5 text-small">
              {t("details.wiki")}
              <ArrowRight aria-hidden className="size-3.5 flex-none" strokeWidth={2.5} />
            </Link>
          )}
        </div>
      </div>
    </StudioDialog>
  );
}
