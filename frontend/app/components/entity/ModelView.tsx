"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Box, Image as ImageIcon, Shirt } from "lucide-react";
import { useCharacter } from "@/app/components/character/character-store";
import { useCharacterManifest } from "@/app/components/character/manifest-store";
import { CharacterStage } from "@/app/components/model/CharacterStage";
import { ModelCanvas } from "@/app/components/model/ModelCanvas";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { clothingNumber, mergeLooks, picksFromIds, studioHref } from "@/lib/character";
import { MODELS_URL } from "@/lib/site";

type View = "picture" | "model" | "worn";

const CHIP =
  "inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-ctl bg-surface-flat px-3.5 text-fine font-bold text-ink transition-colors duration-150 hover:bg-peach";

export function ModelView({
  id,
  label,
  hasModel,
  children,
  className,
}: {
  id: string;
  label: string;
  hasModel: boolean;
  children?: ReactNode;
  className?: string;
}) {
  const t = useTranslations("detail");
  const [view, setView] = useState<View>("picture");
  const pieceId = MODELS_URL ? clothingNumber(id) : null;
  const source = useCharacterManifest(pieceId !== null);
  const saved = useCharacter();
  const manifest = source.status === "ready" ? source.manifest : null;
  const wearable = pieceId !== null && manifest !== null && String(pieceId) in manifest.pieces;
  const model = hasModel && Boolean(MODELS_URL);
  const views: View[] = [...(model ? ["model" as const] : []), ...(wearable ? ["worn" as const] : [])];
  const shown = views.includes(view) ? view : "picture";

  if (shown === "picture" && !children && views.length === 0) return null;

  return (
    <div className={cn("flex w-full flex-col items-center gap-2", className)}>
      {shown === "model" ? (
        <ModelCanvas src={`${MODELS_URL}/e/${id}.glb`} label={label} className="h-64" />
      ) : shown === "worn" && manifest && pieceId ? (
        <CharacterStage
          look={mergeLooks(manifest, saved, picksFromIds(manifest, [pieceId]))}
          label={label}
          coveredOnly
          className="h-80"
        />
      ) : (
        children
      )}
      {views.length > 0 && (
        <div className="flex flex-wrap justify-center gap-1.5">
          {shown !== "picture" && (
            <button type="button" onClick={() => setView("picture")} className={CHIP}>
              <ImageIcon aria-hidden className="size-4" />
              {t("viewPicture")}
            </button>
          )}
          {model && shown !== "model" && (
            <button type="button" onClick={() => setView("model")} className={CHIP}>
              <Box aria-hidden className="size-4" />
              {t("view3d")}
            </button>
          )}
          {wearable && shown !== "worn" && (
            <button type="button" onClick={() => setView("worn")} className={CHIP}>
              <Shirt aria-hidden className="size-4" />
              {t("tryOn")}
            </button>
          )}
        </div>
      )}
      {shown === "worn" && pieceId && (
        <Link href={studioHref([pieceId])} className="link inline-flex min-h-11 items-center text-fine sm:min-h-0">
          {t("openStudio")}
        </Link>
      )}
    </div>
  );
}
