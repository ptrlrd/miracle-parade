import { localize } from "@/lib/localize";
import { FORAGE_SUB_CATEGORIES, type ForageSubCategory, type OmnidexEntity } from "@/types/game-data";

export const OMNIDEX_CATEGORIES = [
  { key: "fauna", tabs: ["aquatic", "land", "shore"] },
  { key: "plants", tabs: ["crops", "flowers", "wild", "forageables"] },
  { key: "food", tabs: ["dishes"] },
] as const;

export type OmnidexCategory = (typeof OMNIDEX_CATEGORIES)[number]["key"];
export type OmnidexTab = (typeof OMNIDEX_CATEGORIES)[number]["tabs"][number];

export const OMNIDEX_TABS: readonly OmnidexTab[] = OMNIDEX_CATEGORIES.flatMap((category) => category.tabs);

export const OMNIDEX_LINKS = [
  { key: "furniture", href: "/furniture" },
  { key: "clothing", href: "/clothing" },
] as const;

const TAB_SPAN = 100000;
const UNNUMBERED = TAB_SPAN - 1;
const TYPE_LABEL = "Type";
const FLOWER_TYPES = new Set(["flower"]);
const WILD_TYPES = new Set(["tree", "shrub"]);

export const OMNIDEX_LEGACY_TYPES: Readonly<Record<string, readonly OmnidexTab[]>> = {
  fish: ["aquatic"],
  bug: ["land"],
  critter: ["shore"],
  crop: ["crops"],
  forage: ["flowers", "wild", "forageables"],
  dish: ["dishes"],
};

export function omnidexTabForType(type: string): string {
  const tabs = OMNIDEX_LEGACY_TYPES[type];
  return tabs ? tabs[tabs.length - 1] : type;
}

export function omnidexCategoryOf(tab: string): OmnidexCategory | null {
  return OMNIDEX_CATEGORIES.find((category) => (category.tabs as readonly string[]).includes(tab))?.key ?? null;
}

const FORAGE_TABS: Readonly<Record<Exclude<ForageSubCategory, "materials">, OmnidexTab>> = {
  flowers: "flowers",
  wild: "wild",
  forageables: "forageables",
};

function forageSubCategory(e: OmnidexEntity): ForageSubCategory | null {
  if (e.kind !== "forage") return null;
  const value: unknown = e.subCategory;
  return FORAGE_SUB_CATEGORIES.find((each) => each === value) ?? null;
}

export function isOmnidexMaterial(e: { kind: string; subCategory?: unknown }): boolean {
  return e.kind === "forage" && e.subCategory === "materials";
}

function typeText(e: OmnidexEntity): string {
  const row = e.extra?.find((detail) => detail.label.eng === TYPE_LABEL);
  return ((row && localize(row.value, "eng")) || "").trim().toLowerCase();
}

export function omnidexTab(e: OmnidexEntity): OmnidexTab {
  switch (e.kind) {
    case "critter":
      return e.category === "fish" ? "aquatic" : e.category === "bug" ? "land" : "shore";
    case "crop":
      return "crops";
    case "recipe":
      return "dishes";
    case "forage": {
      const sub = forageSubCategory(e);
      if (sub) return sub === "materials" ? "forageables" : FORAGE_TABS[sub];
      const type = typeText(e);
      if (FLOWER_TYPES.has(type)) return "flowers";
      if (WILD_TYPES.has(type)) return "wild";
      return "forageables";
    }
  }
}

export function omnidexNumber(catalogNo: number | null | undefined): number | null {
  return typeof catalogNo === "number" && Number.isFinite(catalogNo) && catalogNo > 0 ? catalogNo : null;
}

export function omnidexOrder(tab: OmnidexTab, catalogNo: number | null | undefined): number {
  return OMNIDEX_TABS.indexOf(tab) * TAB_SPAN + Math.min(omnidexNumber(catalogNo) ?? UNNUMBERED, UNNUMBERED);
}
