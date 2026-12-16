"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import { useCharacterManifest } from "@/app/components/character/manifest-store";
import { CharacterStage } from "@/app/components/model/CharacterStage";
import type { CameraPreset } from "@/app/components/model/character-scene";
import { EMPTY_LOOK, wear, type Look } from "@/lib/character";

export default function ProfileLook({
  wearing,
  name,
  className,
  cameraPreset = "full",
  autoRotate = true,
}: {
  wearing: number[];
  name: string;
  className?: string;
  cameraPreset?: CameraPreset;
  autoRotate?: boolean;
}) {
  const t = useTranslations("profile");
  const source = useCharacterManifest();
  const manifest = source.status === "ready" ? source.manifest : null;
  const look: Look = useMemo(
    () => (manifest ? { pieces: wearing.reduce((picks, id) => wear(manifest, picks, id), {}) } : EMPTY_LOOK),
    [manifest, wearing],
  );
  return (
    <CharacterStage
      look={look}
      label={t("characterLabel", { name })}
      cameraPreset={cameraPreset}
      autoRotate={autoRotate}
      className={className}
    />
  );
}
