"use client";

import { createContext, useContext } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { Wardrobe } from "@/app/components/character/PiecePicker";
import type { StudioPrefs } from "@/app/components/character/studio-prefs-store";
import type { Locale } from "@/i18n/locales";
import type { CharacterManifest, CharacterPiece, CharacterSet, Look } from "@/lib/character";
import type { AnimIndex } from "@/lib/character-actions";
import type { DressPerson } from "@/lib/dress-characters";
import { localize } from "@/lib/localize";
import { offerFor, type Offer, type PieceOffers, type Wearer } from "@/lib/piece-offers";
import type { StudioPolicy } from "@/lib/studio-policy";
import type { StudioEvent, StudioState, ToggleTarget } from "@/lib/studio-state";
import type { SetNames } from "@/lib/wardrobe";
import type { SettingsPart } from "./StudioSettings";

export type { AppearanceTab, StudioCategory } from "@/lib/studio-categories";

export type StudioDialogName =
  | { name: "wearing" }
  | { name: "save" }
  | { name: "saved" }
  | { name: "share" }
  | { name: "scan" }
  | { name: "uid" }
  | { name: "more" }
  | { name: "settings"; part: SettingsPart }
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
  toggle: (target: ToggleTarget) => void;
  pending: ReadonlySet<number>;
  offers: PieceOffers;
  wearer: Wearer;
  announce: (message: string) => void;
  policy: StudioPolicy;
  person: DressPerson | null;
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
  const setSize = (set: CharacterSet): string =>
    set.total === undefined
      ? t("pieceCount", { count: set.pieces.length })
      : t("setPieces", { count: set.pieces.length, total: set.total });
  return { t, locale, lookup, slotLabel, pieceLabel, setLabel, setSize };
}

export function useStudioNames() {
  const t = useTranslations("studio");
  const locale = useLocale() as Locale;
  const { manifest, wardrobe, sets } = useStudio();
  return makeStudioNames(t, locale, manifest, wardrobe, sets);
}

export function usePieceOffers() {
  const { offers, wearer } = useStudio();
  const t = useTranslations("studio.offers");
  const priced = (offer: Offer): offer is Required<Offer> => offer.price !== undefined && Boolean(offer.currency);
  return {
    own: (id: number): string | null => {
      const offer = offerFor(offers, wearer, id);
      if (!offer) return null;
      return priced(offer) ? t("priced", offer) : offer.shop;
    },
    yourself: (id: number): string | null => {
      const offer = wearer === "neighbors" ? offerFor(offers, "you", id) : null;
      if (!offer) return null;
      return priced(offer) ? t("yourself", offer) : t("yourselfUnpriced", { shop: offer.shop });
    },
    unknown: t("unknown"),
  };
}

export function pieceEnglish(piece: CharacterPiece, wardrobe: Wardrobe): string[] {
  const entry = wardrobe[piece.id];
  return [entry?.eng, piece.name.eng].filter((name): name is string => Boolean(name));
}
