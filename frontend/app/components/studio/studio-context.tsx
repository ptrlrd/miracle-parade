"use client";

import { createContext, useContext } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { Wardrobe } from "@/app/components/character/PiecePicker";
import type { StudioPrefs } from "@/app/components/character/studio-prefs-store";
import type { Locale } from "@/i18n/locales";
import type { CharacterManifest, CharacterPiece, CharacterSet, CharacterSkin, Look } from "@/lib/character";
import type { AnimIndex } from "@/lib/character-actions";
import { localize } from "@/lib/localize";
import type { StudioEvent, StudioState } from "@/lib/studio-state";
import type { SetNames } from "@/lib/wardrobe";

export type StudioTab = "outfits" | "clothing" | "appearance";
export type AppearanceTab = "hair" | "eyes" | "eyebrows" | "skin" | "hair_color" | "eye_color";
export type SwatchKind = "skin" | "hair" | "eye";

export type StudioDialogName =
  | { name: "wearing" }
  | { name: "save" }
  | { name: "saved" }
  | { name: "share" }
  | { name: "scan" }
  | { name: "settings" }
  | { name: "set"; slug: string }
  | { name: "piece"; id: number };

export interface StudioValue {
  manifest: CharacterManifest;
  wardrobe: Wardrobe;
  sets: SetNames;
  state: StudioState;
  send: (event: StudioEvent) => void;
  saved: Look | null;
  prefs: StudioPrefs;
  index: AnimIndex | null;
  worn: CharacterPiece[];
  openDialog: (dialog: StudioDialogName) => void;
  goTo: (slot: string) => void;
  announce: (message: string) => void;
}

export const StudioContext = createContext<StudioValue | null>(null);

export function useStudio(): StudioValue {
  const value = useContext(StudioContext);
  if (!value) throw new Error("The studio context is missing.");
  return value;
}

type StudioTranslator = ReturnType<typeof useTranslations<"studio">>;
type StudioKey = Parameters<StudioTranslator>[0];

export function makeStudioNames(
  t: StudioTranslator,
  locale: Locale,
  manifest: CharacterManifest,
  wardrobe: Wardrobe,
  sets: SetNames,
) {
  const lookup = (key: string): string | null => (t.has(key as StudioKey) ? t(key as StudioKey) : null);
  const slotLabel = (slot: string): string =>
    lookup(`slots.${slot}`) ??
    (localize(manifest.slots.find((entry) => entry.id === slot)?.label, locale) || slot);
  const pieceLabel = (piece: CharacterPiece): string => {
    const entry = wardrobe[piece.id];
    if (entry?.name) return entry.name;
    const own = localize(piece.name, locale);
    return own && own !== String(piece.id) ? own : t("unnamed", { slot: slotLabel(piece.slot), id: piece.id });
  };
  const setLabel = (set: CharacterSet): string => sets[set.slug]?.name ?? localize(set.name, locale);
  const swatchLabel = (kind: SwatchKind, swatch: CharacterSkin): string =>
    lookup(`swatches.${kind}.${swatch.id}`) ?? (localize(swatch.name, locale) || swatch.id);
  return { t, locale, lookup, slotLabel, pieceLabel, setLabel, swatchLabel };
}

export function useStudioNames() {
  const t = useTranslations("studio");
  const locale = useLocale() as Locale;
  const { manifest, wardrobe, sets } = useStudio();
  return makeStudioNames(t, locale, manifest, wardrobe, sets);
}

export function pieceEnglish(piece: CharacterPiece, wardrobe: Wardrobe): string[] {
  const entry = wardrobe[piece.id];
  return [entry?.eng, piece.name.eng].filter((name): name is string => Boolean(name));
}
