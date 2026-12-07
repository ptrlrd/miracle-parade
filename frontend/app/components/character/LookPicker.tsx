"use client";

import { useTranslations } from "next-intl";
import type { CharacterManifest, Look, LookColor } from "@/lib/character";
import { cn } from "@/lib/cn";
import { SwatchPicker } from "./PiecePicker";

export function LookPicker({
  manifest,
  look,
  onPick,
  compact = false,
}: {
  manifest: CharacterManifest;
  look: Look;
  onPick: (key: LookColor, id: string | null) => void;
  compact?: boolean;
}) {
  const t = useTranslations("look");
  const groups = [
    { key: "skin", label: t("skin"), swatches: manifest.skins, fallback: manifest.defaultSkin, own: false },
    {
      key: "hair_color",
      label: t("hairColor"),
      swatches: manifest.hairColors,
      fallback: manifest.defaultHairColor,
      own: true,
    },
    {
      key: "eye_color",
      label: t("eyeColor"),
      swatches: manifest.eyeColors,
      fallback: manifest.defaultEyeColor,
      own: true,
    },
  ] as const;
  return (
    <div className={cn("flex flex-col", compact ? "gap-2.5" : "gap-4")}>
      {groups
        .filter((group) => group.swatches.length > 0)
        .map((group) => {
          const value = look[group.key];
          const known = group.swatches.some((swatch) => swatch.id === value);
          return (
            <div
              key={group.key}
              className={cn(compact && "flex flex-wrap items-center gap-x-3 gap-y-1.5")}
            >
              <h3
                className={cn(
                  compact ? "w-24 flex-none font-sans text-fine font-extrabold text-muted" : "mb-2",
                )}
              >
                {group.label}
              </h3>
              <SwatchPicker
                swatches={group.swatches}
                chosen={known ? (value ?? null) : value === undefined ? group.fallback : null}
                onPick={(id) => onPick(group.key, id)}
                label={group.label}
                ownLabel={group.own ? t("ownColor") : undefined}
                compact={compact}
              />
            </div>
          );
        })}
    </div>
  );
}
