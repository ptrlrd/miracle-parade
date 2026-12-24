"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { Camera, Trash2 } from "lucide-react";
import { PassportDressLink } from "@/app/components/passport/PassportDress";
import type { DressSource } from "@/app/components/passport/use-dress-href";
import { useNeighborName } from "@/app/components/passport/use-neighbor-name";
import { Button } from "@/app/components/ui";
import { UpdateCardPhoto } from "@/app/components/tools/UpdateCardPhoto";
import { editorApi } from "@/lib/editor-api";
import { recipeNeighbor, type PhotoRecipe } from "@/lib/passport-recipe";

const PassportPhotoBooth = dynamic(() => import("./PassportPhotoBooth"), { ssr: false });

export function PassportPhoto({
  photo,
  onChange,
  recipe,
  lead = true,
}: {
  photo: string;
  onChange: (photo: string) => void;
  recipe?: PhotoRecipe | null;
  lead?: boolean;
}) {
  const t = useTranslations("marketBoard.card.photo");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [updating, setUpdating] = useState(false);
  const locked = busy || updating;
  const [problem, setProblem] = useState("");
  const neighbor = photo ? recipeNeighbor(recipe ?? null) : null;
  const name = useNeighborName(neighbor?.who ?? null);
  const dress: DressSource = neighbor
    ? { kind: "neighbor", portrait: neighbor }
    : photo && recipe
      ? { kind: "own", pose: recipe.pose, view: recipe.view }
      : null;

  async function remove() {
    setBusy(true);
    setProblem("");
    try {
      onChange((await editorApi.removePassportPhoto()).photo);
    } catch {
      setProblem(t("removeFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {lead && <p className="text-fine text-muted">{neighbor ? t("leadNeighbor", { name }) : t("lead")}</p>}
      <div className="flex flex-wrap items-center gap-2">
        {photo && (
          <figure className="flex w-[4.5rem] flex-col items-center gap-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photo}
              alt={neighbor ? t("altNeighbor", { name }) : t("alt")}
              width={72}
              height={101}
              className="aspect-[5/7] h-[6.3rem] w-[4.5rem] rounded-ctl border-2 border-line object-cover"
            />
            {neighbor && (
              <figcaption className="w-full text-center text-fine leading-tight font-bold break-words">{name}</figcaption>
            )}
          </figure>
        )}
        <Button variant="secondary" size="sm" className="min-h-11!" disabled={locked} onClick={() => setOpen(true)}>
          <Camera aria-hidden className="size-4" strokeWidth={2.5} />
          {photo ? t("change") : t("use")}
        </Button>
        {photo && recipe && <UpdateCardPhoto recipe={recipe} onUpdated={onChange} onWorking={setUpdating} disabled={busy || open} />}
        {photo && (
          <Button variant="quiet" size="sm" className="min-h-11!" disabled={locked} onClick={() => void remove()}>
            <Trash2 aria-hidden className="size-4" strokeWidth={2.5} />
            {t("remove")}
          </Button>
        )}
      </div>
      {!photo && <p className="text-fine text-muted">{t("none")}</p>}
      <PassportDressLink source={dress} />
      {photo && recipe === null && <p className="text-fine text-muted">{t("retakeOnce")}</p>}
      {problem && (
        <p role="alert" className="text-fine font-bold text-danger">
          {problem}
        </p>
      )}
      {open && (
        <PassportPhotoBooth
          neighbor={neighbor}
          start={photo && recipe && !neighbor ? { pose: recipe.pose, view: recipe.view, at: recipe.at } : null}
          onClose={() => setOpen(false)}
          onSaved={(next) => {
            onChange(next);
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}
