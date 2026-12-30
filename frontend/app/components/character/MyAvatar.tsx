"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useCharacterActions } from "@/app/components/character/actions-store";
import { useCharacter } from "@/app/components/character/character-store";
import { useCharacterManifest } from "@/app/components/character/manifest-store";
import { CharacterStage, type StageQuality } from "@/app/components/model/CharacterStage";
import type { Motion } from "@/app/components/model/character-scene";
import { useReducedMotion } from "@/app/components/studio/studio-ui";
import { usePhotoMotion } from "@/app/components/tools/photo-scene";
import { buttonClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { EMPTY_LOOK, STUDIO_PATH, type Look } from "@/lib/character";
import { cn } from "@/lib/cn";
import { withReturn } from "@/lib/studio-return";

const IDLE_QUALITY: StageQuality = { antialias: true, pixelRatioCap: 2, frameCap: 30 };
const SHORTEST_MOVEMENT_SECONDS = 0.5;
const NO_BROKEN_CLIPS: ReadonlySet<string> = new Set();

function useIdleMotion(look: Look): { motion: Motion | null; onClipFailed: () => void } {
  const [broken, setBroken] = useState(false);
  const wanted = !useReducedMotion() && !broken;
  const source = useCharacterManifest();
  const actions = useCharacterActions(wanted);
  const { motion } = usePhotoMotion(
    source.status === "ready" ? source.manifest : null,
    look,
    wanted && actions.status === "ready" ? actions.index : null,
    null,
    NO_BROKEN_CLIPS,
  );
  const moves = (motion?.clip?.duration ?? 0) >= SHORTEST_MOVEMENT_SECONDS;
  return { motion: moves ? motion : null, onClipFailed: () => setBroken(true) };
}

export function EditAvatarButton({
  returnKey,
  className,
  size = "md",
}: {
  returnKey: string;
  className?: string;
  size?: "sm" | "compact" | "md";
}) {
  const t = useTranslations("avatar");
  return (
    <Link
      href={withReturn(STUDIO_PATH, returnKey)}
      className={cn(buttonClasses({ variant: "primary", size }), className)}
    >
      {t("open")}
    </Link>
  );
}

export function MyAvatar({ returnKey, className }: { returnKey: string; className?: string }) {
  const t = useTranslations("avatar");
  const saved = useCharacter();
  const look = saved ?? EMPTY_LOOK;
  const { motion, onClipFailed } = useIdleMotion(look);
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div className="section-clothing mx-auto w-full max-w-sm">
        <CharacterStage
          look={look}
          label={t("stageLabel")}
          autoRotate={false}
          motion={motion}
          easeIn
          coveredOnly
          quality={IDLE_QUALITY}
          onClipFailed={onClipFailed}
          className="infobox-pic h-[22rem] sm:h-[26rem]"
        />
      </div>
      {!saved && <p className="text-center text-small text-muted">{t("empty")}</p>}
      <EditAvatarButton returnKey={returnKey} className="self-center" />
    </div>
  );
}
