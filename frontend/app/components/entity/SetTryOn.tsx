"use client";

import { useCallback, useMemo, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { useCharacter } from "@/app/components/character/character-store";
import { useCharacterManifest } from "@/app/components/character/manifest-store";
import { CharacterStage } from "@/app/components/model/CharacterStage";
import { WAITING_STAGE } from "@/lib/dressed";
import { Link } from "@/i18n/navigation";
import { EMPTY_LOOK, STUDIO_PATH, idsFromPicks, lookHref, mergeLooks, wearSet } from "@/lib/character";
import { withReturn } from "@/lib/studio-return";

export interface SetTryOnProps {
  setSlug: string;
  returnKey: string;
  label: string;
  fallback?: ReactNode;
}

export function SetTryOn({ setSlug, returnKey, label, fallback }: SetTryOnProps) {
  const t = useTranslations("studio");
  const source = useCharacterManifest();
  const saved = useCharacter();
  const [failed, setFailed] = useState(false);
  const fail = useCallback(() => setFailed(true), []);
  const recover = useCallback(() => setFailed(false), []);
  const manifest = source.status === "ready" ? source.manifest : null;
  const set = manifest?.sets.find((entry) => entry.slug === setSlug) ?? null;
  const look = useMemo(
    () =>
      manifest && set
        ? mergeLooks(manifest, saved, wearSet(manifest, {}, set))
        : EMPTY_LOOK,
    [manifest, set, saved],
  );
  const studio = manifest && set && (
    <Link href={withReturn(lookHref(manifest, idsFromPicks(manifest, wearSet(manifest, {}, set))), returnKey)} className="link inline-flex min-h-11 items-center text-small">
      {t("openStudio")}
    </Link>
  );
  const stage = (
    <CharacterStage
      look={look}
      label={label}
      dressedOnly
      coveredOnly
      autoRotate={false}
      onUnavailable={fail}
      onRecovered={recover}
      className="infobox-pic h-[22rem] sm:h-[28rem]"
    />
  );
  if (source.status === "missing" || (source.status === "ready" && !set)) {
    if (!fallback) return null;
    return (
      <div className="flex flex-col gap-2">
        {fallback}
        {studio}
      </div>
    );
  }
  if (failed) {
    return (
      <div className="relative flex flex-col gap-2">
        {fallback}
        {fallback ? studio : null}
        <div aria-hidden className={WAITING_STAGE}>
          {stage}
        </div>
      </div>
    );
  }
  return (
    <div className="section-clothing flex flex-col gap-2">
      {stage}
      <p className="text-small text-muted">
        {saved ? t("tryOnSaved") : t("tryOnDefault")}{" "}
        {!saved && (
          <Link href={withReturn(STUDIO_PATH, returnKey)} className="link">
            {t("makeMine")}
          </Link>
        )}
      </p>
      {studio}
    </div>
  );
}
