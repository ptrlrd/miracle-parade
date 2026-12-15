"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { CHARACTER_URL, useCharacterManifest } from "@/app/components/character/manifest-store";
import { resolveOutfit, type Look } from "@/lib/character";
import { cn } from "@/lib/cn";
import { StageNote } from "./ModelCanvas";
import type { CharacterScene } from "./character-scene";

const DRESS_TIMEOUT = 30_000;

export function CharacterStage({
  look,
  label,
  className,
  dressedOnly = false,
  onUnavailable,
}: {
  look: Look;
  label: string;
  className?: string;
  dressedOnly?: boolean;
  onUnavailable?: () => void;
}) {
  const t = useTranslations("model");
  const source = useCharacterManifest();
  const manifest = source.status === "ready" ? source.manifest : null;
  const host = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<CharacterScene | null>(null);
  const [failed, setFailed] = useState(false);
  const [missing, setMissing] = useState(0);
  const [dressedKey, setDressedKey] = useState<string | null>(null);

  useEffect(() => {
    const element = host.current;
    if (!element || !manifest) return;
    let stopped = false;
    let made: CharacterScene | null = null;
    import("./character-scene")
      .then(({ CharacterScene }) => CharacterScene.create(element, manifest, CHARACTER_URL))
      .then((created) => {
        if (stopped) return created.dispose();
        made = created;
        setScene(created);
      })
      .catch(() => {
        if (!stopped) setFailed(true);
      });
    return () => {
      stopped = true;
      made?.dispose();
    };
  }, [manifest]);

  const lookKey = JSON.stringify(look);
  const outfit = useMemo(
    () => (manifest ? resolveOutfit(manifest, JSON.parse(lookKey) as Look) : null),
    [manifest, lookKey],
  );

  useEffect(() => {
    if (!scene || !outfit) return;
    let stopped = false;
    scene
      .show(outfit)
      .then((lost) => {
        if (stopped) return;
        setMissing(lost);
        if (dressedOnly && outfit.worn.length > 0 && lost >= outfit.worn.length) setFailed(true);
        else setDressedKey(lookKey);
      })
      .catch(() => {
        if (!stopped && dressedOnly) setFailed(true);
      });
    return () => {
      stopped = true;
    };
  }, [scene, outfit, lookKey, dressedOnly]);

  const dressed = !dressedOnly || (scene !== null && dressedKey === lookKey);
  const unavailable = failed || source.status === "missing";

  useEffect(() => {
    if (!dressedOnly || dressed || unavailable) return;
    const timer = window.setTimeout(() => setFailed(true), DRESS_TIMEOUT);
    return () => window.clearTimeout(timer);
  }, [dressedOnly, dressed, unavailable]);

  useEffect(() => {
    if (unavailable) onUnavailable?.();
  }, [unavailable, onUnavailable]);
  return (
    <div
      ref={host}
      role="img"
      aria-label={label}
      aria-busy={!unavailable && !dressed}
      title={scene && dressed ? t("hint") : undefined}
      className={cn(
        "relative w-full overflow-hidden",
        dressedOnly && "[&>canvas]:transition-opacity [&>canvas]:duration-300 motion-reduce:[&>canvas]:transition-none",
        dressedOnly && !dressed && "[&>canvas]:opacity-0",
        className,
      )}
    >
      {unavailable ? (
        <StageNote>{t("unavailable")}</StageNote>
      ) : !scene || !dressed ? (
        <StageNote progress={dressedOnly}>{t("loading")}</StageNote>
      ) : (
        missing > 0 && (
          <p
            role="status"
            className="pointer-events-none absolute inset-x-0 bottom-1 px-3 text-center text-micro font-bold text-muted"
          >
            {t("piecesMissing", { count: missing })}
          </p>
        )
      )}
    </div>
  );
}
