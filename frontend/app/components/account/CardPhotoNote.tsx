"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useDressRoster } from "@/app/components/character/dress-roster-context";
import { UpdateCardPhoto } from "@/app/components/tools/UpdateCardPhoto";
import { editorApi } from "@/lib/editor-api";
import { readRecipe, type PhotoRecipe } from "@/lib/passport-recipe";

export type PhotoState = {
  hasPhoto: boolean | null;
  recipe: PhotoRecipe | null;
  retake: boolean;
};

export function usePhotoState(): [PhotoState, (retake: boolean) => void] {
  const offered = useDressRoster();
  const [state, setState] = useState<PhotoState>({ hasPhoto: null, recipe: null, retake: false });

  useEffect(() => {
    let current = true;
    editorApi
      .passportState()
      .then((passport) => {
        if (!current) return;
        const recipe = passport.photo ? readRecipe(passport.recipe, offered) : null;
        setState({
          hasPhoto: Boolean(passport.photo),
          recipe,
          retake: Boolean(passport.photo) && recipe === null,
        });
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [offered]);

  return [state, (retake) => setState((now) => ({ ...now, retake }))];
}

export function CardPhotoNote({
  state,
  onUpdated,
}: {
  state: PhotoState;
  onUpdated: () => void;
}) {
  const t = useTranslations("account.player");
  const photo = useTranslations("marketBoard.card.photo");

  if (state.hasPhoto === null) return null;

  if (!state.hasPhoto) {
    return (
      <a href="#passport" className="link inline-flex min-h-11 items-center text-small font-bold">
        {t("lookTake")}
      </a>
    );
  }

  if (state.recipe) {
    return (
      <>
        <p className="text-fine text-muted">{t("lookOneTap")}</p>
        <div className="flex flex-wrap items-center gap-2">
          <UpdateCardPhoto recipe={state.recipe} onUpdated={onUpdated} />
        </div>
      </>
    );
  }

  return (
    <>
      <a href="#passport" className="link inline-flex min-h-11 items-center text-small font-bold">
        {t("lookRetake")}
      </a>
      {state.retake && <p className="text-fine text-muted">{photo("retakeOnce")}</p>}
    </>
  );
}
