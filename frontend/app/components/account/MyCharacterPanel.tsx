"use client";

import { useId } from "react";
import { useLocale, useTranslations } from "next-intl";
import { setCharacter, useCharacter } from "@/app/components/character/character-store";
import { useCharacterManifest } from "@/app/components/character/manifest-store";
import { LookPicker } from "@/app/components/character/LookPicker";
import { PieceGrid, type Wardrobe } from "@/app/components/character/PiecePicker";
import { CharacterStage } from "@/app/components/model/CharacterStage";
import { Button, buttonClasses } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import {
  colorsOf,
  EMPTY_LOOK,
  idsFromPicks,
  isOptional,
  knownPicks,
  resolveOutfit,
  studioHref,
  takeOff,
  wear,
  type Look,
  type LookColor,
  type LookColors,
} from "@/lib/character";
import { localize } from "@/lib/localize";

export function MyCharacterPanel({ wardrobe }: { wardrobe: Wardrobe }) {
  const t = useTranslations("account");
  const locale = useLocale() as Locale;
  const uid = useId();
  const source = useCharacterManifest();
  const manifest = source.status === "ready" ? source.manifest : null;
  const saved = useCharacter();
  const look: Look = saved ?? EMPTY_LOOK;

  const heading = (
    <div>
      <h2 id={`${uid}-title`}>{t("characterTitle")}</h2>
      <p className="mt-1 max-w-measure text-small text-muted">{t("characterLead")}</p>
    </div>
  );
  const stage = (
    <CharacterStage
      look={look}
      label={t("characterTitle")}
      className="infobox-pic h-[36svh] min-h-56 lg:h-[30rem]"
    />
  );
  if (!manifest) {
    return (
      <section aria-labelledby={`${uid}-title`} className="section-clothing flex flex-col gap-4">
        {heading}
        <div className="mx-auto w-full max-w-md">{stage}</div>
      </section>
    );
  }

  const picks = knownPicks(manifest, look.pieces);
  const worn = resolveOutfit(manifest, look).worn.map((entry) => entry.piece);
  const slots = manifest.slots.filter((slot) => slot.bodyLook);
  const colors = colorsOf(look);
  const save = (pieces: Record<string, number>, next: LookColors = colors) =>
    setCharacter({ pieces, ...next });
  const paint = (key: LookColor, id: string | null) => {
    const next = { ...colors };
    if (id) next[key] = id;
    else delete next[key];
    save(picks, next);
  };

  return (
    <section aria-labelledby={`${uid}-title`} className="section-clothing flex flex-col gap-4">
      {heading}
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:items-start lg:gap-7">
        <div className="max-lg:contents lg:sticky lg:top-[calc(var(--spacing-header)+1rem)]">
          <div className="z-10 -mx-4 bg-sheet px-4 max-lg:sticky max-lg:top-(--spacing-header) sm:-mx-[1.625rem] sm:px-[1.625rem] lg:mx-0 lg:bg-transparent lg:px-0">
            {stage}
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:mt-2">
            <Link
              href={studioHref(idsFromPicks(manifest, picks), colors)}
              className={buttonClasses({ variant: "secondary", size: "sm" })}
            >
              {t("characterStudio")}
            </Link>
            <Button variant="quiet" size="sm" disabled={!saved} onClick={() => setCharacter(null)}>
              {t("characterReset")}
            </Button>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <LookPicker manifest={manifest} look={look} onPick={paint} />
          {slots.map((slot) => (
            <div key={slot.id}>
              <h3>{localize(slot.label, locale)}</h3>
              <div className="mt-2">
                <PieceGrid
                  pieces={Object.values(manifest.pieces).filter((piece) => piece.slot === slot.id)}
                  worn={worn.find((piece) => piece.slot === slot.id)?.id}
                  wardrobe={wardrobe}
                  onPick={(id) => save(wear(manifest, picks, id))}
                  onClear={
                    isOptional(manifest, slot.id) ? () => save(takeOff(picks, slot.id)) : undefined
                  }
                />
              </div>
            </div>
          ))}
          <p className="rounded-ctl bg-note px-3.5 py-2.5 text-small font-bold">
            {t("savedAccount")}
          </p>
        </div>
      </div>
    </section>
  );
}
