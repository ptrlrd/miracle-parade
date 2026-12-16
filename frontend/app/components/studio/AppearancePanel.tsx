"use client";

import { Ban } from "lucide-react";
import { OWN_COLOR, type CharacterSkin, type LookColor } from "@/lib/character";
import { useStudio, useStudioNames, type SwatchKind } from "./studio-context";
import { cardButton } from "./studio-ui";
import { CardGrid, WornMark } from "./PieceCards";

const COLOR_KIND: Record<LookColor, SwatchKind> = { skin: "skin", hair_color: "hair", eye_color: "eye" };

export function SwatchCards({ colorKey, row = false }: { colorKey: LookColor; row?: boolean }) {
  const { manifest, state, send, announce } = useStudio();
  const { t, swatchLabel } = useStudioNames();
  const kind = COLOR_KIND[colorKey];
  const swatches =
    colorKey === "skin" ? manifest.skins : colorKey === "hair_color" ? manifest.hairColors : manifest.eyeColors;
  const fallback =
    colorKey === "skin"
      ? manifest.defaultSkin
      : colorKey === "hair_color"
        ? manifest.defaultHairColor
        : manifest.defaultEyeColor;
  const value = state.look[colorKey];
  const known = swatches.some((swatch) => swatch.id === value);
  const chosen = known ? (value ?? null) : value === OWN_COLOR ? null : fallback;
  const pick = (swatch: CharacterSkin | null, name: string) => {
    send({ type: "color", key: colorKey, value: swatch?.id ?? null });
    announce(t("a11y.nowWearing", { name }));
  };
  const own = colorKey !== "skin";
  return (
    <CardGrid row={row}>
      {own && (
        <li className="relative min-w-0">
          <button
            type="button"
            aria-pressed={chosen === null}
            onClick={() => pick(null, t("ownColorName"))}
            className={cardButton(chosen === null)}
          >
            {chosen === null && <WornMark />}
            <span className="grid aspect-square w-full place-items-center rounded-ctl border-[3px] border-paper bg-tile">
              <Ban aria-hidden className="size-1/3 text-muted" strokeWidth={1.75} />
            </span>
            <span className="mt-1.5 line-clamp-2 px-0.5 text-fine font-extrabold">{t("ownColorName")}</span>
          </button>
        </li>
      )}
      {swatches.map((swatch) => {
        const name = swatchLabel(kind, swatch);
        const active = chosen === swatch.id;
        return (
          <li key={swatch.id} className="relative min-w-0">
            <button type="button" aria-pressed={active} onClick={() => pick(swatch, name)} className={cardButton(active)}>
              {active && <WornMark />}
              <span className="grid aspect-square w-full place-items-center rounded-ctl border-[3px] border-paper bg-tile">
                <span
                  aria-hidden
                  className="block size-3/5 rounded-full border-[3px] border-paper"
                  style={{ background: swatch.color }}
                />
              </span>
              <span className="mt-1.5 line-clamp-2 px-0.5 text-fine font-extrabold">{name}</span>
            </button>
          </li>
        );
      })}
    </CardGrid>
  );
}
