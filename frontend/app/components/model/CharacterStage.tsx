"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { CHARACTER_URL, useCharacterManifest } from "@/app/components/character/manifest-store";
import { resolveOutfit, type Look } from "@/lib/character";
import { cn } from "@/lib/cn";
import { StageNote } from "./ModelCanvas";
import type { CharacterScene } from "./character-scene";

export function CharacterStage({
  look,
  label,
  className,
}: {
  look: Look;
  label: string;
  className?: string;
}) {
  const t = useTranslations("model");
  const source = useCharacterManifest();
  const manifest = source.status === "ready" ? source.manifest : null;
  const host = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<CharacterScene | null>(null);
  const [failed, setFailed] = useState(false);
  const [missing, setMissing] = useState(0);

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
    void scene.show(outfit).then((lost) => {
      if (!stopped) setMissing(lost);
    });
    return () => {
      stopped = true;
    };
  }, [scene, outfit]);

  const unavailable = failed || source.status === "missing";
  return (
    <div
      ref={host}
      role="img"
      aria-label={label}
      aria-busy={!unavailable && !scene}
      title={scene ? t("hint") : undefined}
      className={cn("relative w-full overflow-hidden", className)}
    >
      {unavailable ? (
        <StageNote>{t("unavailable")}</StageNote>
      ) : !scene ? (
        <StageNote>{t("loading")}</StageNote>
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
