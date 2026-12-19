"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { UpdateCardPhoto } from "@/app/components/tools/UpdateCardPhoto";
import { editorApi } from "@/lib/editor-api";
import { readRecipe, type PhotoRecipe } from "@/lib/passport-recipe";

export function CardPhotoNote() {
  const t = useTranslations("account.player");
  const photo = useTranslations("marketBoard.card.photo");
  const [recipe, setRecipe] = useState<PhotoRecipe | null>(null);
  const [retake, setRetake] = useState(false);

  useEffect(() => {
    let current = true;
    editorApi
      .passportState()
      .then((state) => {
        if (!current) return;
        setRecipe(state.photo ? readRecipe(state.recipe) : null);
        setRetake(Boolean(state.photo) && readRecipe(state.recipe) === null);
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, []);

  if (recipe) {
    return (
      <>
        <p className="text-fine text-muted">{t("lookOneTap")}</p>
        <div className="flex flex-wrap items-center gap-2">
          <UpdateCardPhoto recipe={recipe} onUpdated={() => setRetake(false)} />
        </div>
      </>
    );
  }

  return (
    <>
      <a href="#passport" className="link inline-flex min-h-11 items-center text-small font-bold">
        {t("lookRetake")}
      </a>
      {retake && <p className="text-fine text-muted">{photo("retakeOnce")}</p>}
    </>
  );
}
