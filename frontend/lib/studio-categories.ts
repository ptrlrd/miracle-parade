import type { CharacterManifest } from "./character";

export const STUDIO_CATEGORIES = [
  "sets",
  "dress",
  "top",
  "bottom",
  "socks",
  "shoes",
  "accessories",
  "appearance",
] as const;
export type StudioCategory = (typeof STUDIO_CATEGORIES)[number];

export const APPEARANCE_TABS = ["hair", "eyes", "eyebrows", "skin"] as const;
export type AppearanceTab = (typeof APPEARANCE_TABS)[number];

const SINGLE_SLOT: Partial<Record<StudioCategory, string>> = {
  dress: "dress",
  top: "top",
  bottom: "bottom",
  socks: "socks",
  shoes: "shoes",
};

const STYLE_SLOTS: readonly string[] = ["hair", "eyes", "eyebrows"];

export function isStyleSlot(slot: string): slot is "hair" | "eyes" | "eyebrows" {
  return STYLE_SLOTS.includes(slot);
}

export function categoryOfSlot(slot: string, bodyLook: boolean): StudioCategory | null {
  if (isStyleSlot(slot)) return "appearance";
  for (const [category, id] of Object.entries(SINGLE_SLOT)) {
    if (id === slot) return category as StudioCategory;
  }
  return bodyLook ? null : "accessories";
}

export function slotsOfCategory(manifest: CharacterManifest, category: StudioCategory): string[] {
  if (category === "sets" || category === "appearance") return [];
  return manifest.slots
    .filter((slot) => categoryOfSlot(slot.id, slot.bodyLook) === category)
    .map((slot) => slot.id);
}

export interface SlotPlace {
  category: StudioCategory;
  slot: string;
  sub?: AppearanceTab;
}

const LEGACY_PLACES: Readonly<Record<string, SlotPlace>> = {
  hair_color: { category: "appearance", slot: "hair", sub: "hair" },
  eye_color: { category: "appearance", slot: "eyes", sub: "eyes" },
  outfits: { category: "sets", slot: "" },
};

export function placeOfSlot(manifest: CharacterManifest, slot: string): SlotPlace | null {
  const entry = manifest.slots.find((candidate) => candidate.id === slot);
  if (!entry) return Object.hasOwn(LEGACY_PLACES, slot) ? LEGACY_PLACES[slot] : null;
  const category = categoryOfSlot(slot, entry.bodyLook);
  if (!category) return null;
  return isStyleSlot(slot) ? { category, slot, sub: slot } : { category, slot };
}

export function placeOrSets(manifest: CharacterManifest, slot: string): SlotPlace {
  return placeOfSlot(manifest, slot) ?? { category: "sets", slot: "" };
}

export interface CategoryRules {
  appearance: boolean;
  hideEmpty: boolean;
}

export function visibleCategories(manifest: CharacterManifest, rules: CategoryRules): StudioCategory[] {
  const slotsWithPieces = new Set(
    Object.values(manifest.pieces)
      .filter((piece) => !piece.starter)
      .map((piece) => piece.slot),
  );
  return STUDIO_CATEGORIES.filter((category) => {
    if (category === "appearance" && !rules.appearance) return false;
    if (!rules.hideEmpty) return true;
    if (category === "sets") return manifest.sets.length > 0;
    if (category === "appearance") {
      return manifest.skins.length > 0 || [...STYLE_SLOTS].some((slot) => slotsWithPieces.has(slot));
    }
    return slotsOfCategory(manifest, category).some((slot) => slotsWithPieces.has(slot));
  });
}
