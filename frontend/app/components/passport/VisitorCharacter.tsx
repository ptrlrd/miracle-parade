"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useCharacterActions } from "@/app/components/character/actions-store";
import { useCharacterManifest } from "@/app/components/character/manifest-store";
import { CharacterStage, type StageHandle, type StageStatus } from "@/app/components/model/CharacterStage";
import { PhotoBackdrop } from "@/app/components/tools/PhotoBackdrop";
import { usePhotoMotion } from "@/app/components/tools/photo-scene";
import type { Look } from "@/lib/character";
import { DEFAULT_PORTRAIT_RECIPE } from "@/lib/anonymous-passport";
import { recipeBackground } from "@/lib/passport-recipe";

const NO_CLIPS: ReadonlySet<string> = new Set();

export function VisitorCharacter({ look }: { look: Look }) {
  const t = useTranslations("passportMaker.character");
  const source = useCharacterManifest(true);
  const manifest = source.status === "ready" ? source.manifest : null;
  const actions = useCharacterActions();
  const index = actions.status === "ready" ? actions.index : null;
  const handle = useRef<StageHandle>(null);
  const [status, setStatus] = useState<StageStatus>("loading");
  const { motion } = usePhotoMotion(manifest, look, index, DEFAULT_PORTRAIT_RECIPE.pose, NO_CLIPS);
  const lost = source.status === "missing" || actions.status === "missing" || status === "failed";

  useEffect(() => {
    if (status === "ready") handle.current?.showView(DEFAULT_PORTRAIT_RECIPE.view);
  }, [status, look]);

  return (
    <div className="flex flex-col gap-2">
      <p className="text-small font-bold">{t("title")}</p>
      {lost ? (
        <p role="alert" className="text-fine font-bold text-danger">
          {t("failed")}
        </p>
      ) : (
        <div className="relative isolate aspect-[5/7] w-44 overflow-hidden rounded-ctl border-2 border-line">
          <PhotoBackdrop id={recipeBackground(DEFAULT_PORTRAIT_RECIPE)} className="absolute inset-0 -z-10 size-full" />
          {manifest && motion && (
            <CharacterStage
              ref={handle}
              look={look}
              label={t("alt")}
              motion={motion}
              autoRotate={false}
              frozen
              notes={false}
              onStatus={setStatus}
              className="absolute inset-0 h-full"
            />
          )}
          {status !== "ready" && (
            <p role="status" className="absolute inset-x-0 bottom-2 px-2 text-center text-fine font-bold text-muted">
              {t("loading")}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
