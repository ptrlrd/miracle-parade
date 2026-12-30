"use client";

import { useEffect, useMemo } from "react";
import { useTranslations } from "next-intl";
import { useCharacterManifest } from "@/app/components/character/manifest-store";
import { CharacterStage } from "@/app/components/model/CharacterStage";
import { profileLook } from "@/lib/profile-look";

export default function ProfileLook({
  wearing,
  body,
  name,
  onUnavailable,
  onRecovered,
}: {
  wearing: string[];
  body: unknown;
  name: string;
  onUnavailable: () => void;
  onRecovered?: () => void;
}) {
  const t = useTranslations("profile");
  const source = useCharacterManifest();
  const manifest = source.status === "ready" ? source.manifest : null;
  const look = useMemo(() => (manifest ? profileLook(manifest, body, wearing) : null), [manifest, body, wearing]);
  const empty = manifest !== null && look === null;
  useEffect(() => {
    if (empty) onUnavailable();
  }, [empty, onUnavailable]);
  if (!look) return null;
  return (
    <CharacterStage
      look={look}
      label={t("characterLabel", { name })}
      dressedOnly
      coveredOnly
      autoRotate={false}
      onUnavailable={onUnavailable}
      onRecovered={onRecovered}
      className="h-full"
    />
  );
}
