"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import { useCharacter } from "@/app/components/character/character-store";
import { useCharacterManifest } from "@/app/components/character/manifest-store";
import { CharacterStage } from "@/app/components/model/CharacterStage";
import { Link } from "@/i18n/navigation";
import { EMPTY_LOOK, mergeLooks, studioHref, wearSet } from "@/lib/character";

export interface BannerTryOnProps {
  setSlug: string;
  label: string;
}

export function BannerTryOn({ setSlug, label }: BannerTryOnProps) {
  const t = useTranslations("studio");
  const source = useCharacterManifest();
  const saved = useCharacter();
  const manifest = source.status === "ready" ? source.manifest : null;
  const set = manifest?.sets.find((entry) => entry.slug === setSlug) ?? null;
  const look = useMemo(
    () =>
      manifest && set
        ? mergeLooks(manifest, saved, wearSet(manifest, {}, set))
        : EMPTY_LOOK,
    [manifest, set, saved],
  );
  if (source.status === "missing" || (source.status === "ready" && !set))
    return null;
  return (
    <div className="section-clothing flex flex-col gap-2">
      <CharacterStage
        look={look}
        label={label}
        className="infobox-pic h-[22rem] sm:h-[28rem]"
      />
      <p className="text-small text-muted">
        {saved ? t("tryOnSaved") : t("tryOnDefault")}{" "}
        {!saved && (
          <Link href="/account#character" className="link">
            {t("makeMine")}
          </Link>
        )}
      </p>
      {set && (
        <Link href={studioHref(set.pieces)} className="link text-small">
          {t("openStudio")}
        </Link>
      )}
    </div>
  );
}
