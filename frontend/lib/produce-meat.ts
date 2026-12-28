import { normalizeQuery } from "@/lib/search-index";

export const PRODUCE_CLASSES = ["vegetable", "bamboo shoot", "fruit", "grain", "mushroom", "flower"] as const;
export const MEAT_CLASSES = ["meat", "egg", "milk", "fish", "seafood"] as const;
export const BLENDER = "Blender";
const CROP_CLASSES = ["vegetable", "fruit", "grain"] as const;
const GRADED_CLASSES = [...CROP_CLASSES, ...MEAT_CLASSES] as const;
const BLENDER_CLASSES = [...CROP_CLASSES, "shellfish", "egg", "milk"] as const;

const GRADE_NOTE = /\s*\(\s*(rare|stellar)\s*\)\s*$/;
const GRADE_VALUE = { rare: 2, stellar: 3 } as const;
const BOTH_NAMES = new Set(["produce or meat", "vegetable meat dish"]);

function classKey(plain: string, grade?: number): string {
  return `class:${plain}${grade ? `#${grade}` : ""}`;
}

function openClasses(blender: boolean, graded: boolean): readonly string[] {
  if (blender) return graded ? CROP_CLASSES : BLENDER_CLASSES;
  return graded ? GRADED_CLASSES : [...PRODUCE_CLASSES, ...MEAT_CLASSES];
}

export function produceMeatKeys(name: string, cookware?: string): string[] {
  const plain = normalizeQuery(name);
  const grade = GRADE_NOTE.exec(plain)?.[1] as keyof typeof GRADE_VALUE | undefined;
  const base = plain.replace(GRADE_NOTE, "");
  const both = BOTH_NAMES.has(base);
  const meatOnly = base === "meat dish" || (base === "meat" && grade !== undefined);
  if (!both && !meatOnly) return [];
  const value = grade ? GRADE_VALUE[grade] : undefined;
  const classes = both ? openClasses(cookware === BLENDER, grade !== undefined) : MEAT_CLASSES;
  return classes.map((each) => classKey(each, value));
}

export function slotClassKeys(names: readonly string[], cookware?: string): string[] {
  const plain = names.map((name) => normalizeQuery(name));
  const open = plain.includes("vegetable") && plain.includes("meat dish");
  return open
    ? openClasses(cookware === BLENDER, false).map((each) => classKey(each))
    : names.flatMap((name) => produceMeatKeys(name, cookware));
}

export function isProduceMeatNeed(need: { options: readonly string[] }): boolean {
  const names = need.options.map((option) => option.replace(/^name:/, ""));
  if (names.some((name) => BOTH_NAMES.has(name.replace(GRADE_NOTE, "")))) return true;
  return names.includes("meat dish") && names.includes("vegetable");
}

export type SlotGrade = "rare" | "stellar";

export interface SlotLabels {
  produceMeat: string;
  produceMeatRare: string;
  produceMeatStellar: string;
  meatRare: string;
  meatStellar: string;
}

export type SlotLabelTable = Readonly<Record<string, SlotLabels>>;

export type SlotFamily = { half: "both" | "meat"; grade?: SlotGrade };

const EITHER_SLOT = /^vegetable\s*\/\s*meat dish$/i;
const EITHER_GRADED = /^vegetable meat dish\s*\(\s*(rare|stellar)\s*\)$/i;
const MEAT_GRADED = /^meat dish\s*\(\s*(rare|stellar)\s*\)$/i;

export function slotFamily(english: string): SlotFamily | null {
  const text = english.trim();
  if (EITHER_SLOT.test(text)) return { half: "both" };
  const either = EITHER_GRADED.exec(text);
  if (either) return { half: "both", grade: either[1].toLowerCase() as SlotGrade };
  const meat = MEAT_GRADED.exec(text);
  if (meat) return { half: "meat", grade: meat[1].toLowerCase() as SlotGrade };
  return null;
}

const SHOWN_SLOT = /^(produce or meat|meat)(?:\s*\(\s*(rare|stellar)\s*\))?$/;

export function slotContents(english: string): SlotFamily | null {
  const own = slotFamily(english);
  if (own) return own;
  const shown = SHOWN_SLOT.exec(normalizeQuery(english));
  if (!shown) return null;
  const grade = shown[2] as SlotGrade | undefined;
  if (shown[1] === "meat" && !grade) return null;
  return { half: shown[1] === "meat" ? "meat" : "both", ...(grade ? { grade } : {}) };
}

export function slotLabel(labels: SlotLabels, family: SlotFamily): string {
  if (family.half === "both") {
    if (family.grade === "rare") return labels.produceMeatRare;
    if (family.grade === "stellar") return labels.produceMeatStellar;
    return labels.produceMeat;
  }
  return family.grade === "stellar" ? labels.meatStellar : labels.meatRare;
}

export function relabelIngredientText(
  value: Readonly<Record<string, string | undefined>>,
  table: SlotLabelTable,
): Record<string, string | undefined> {
  const english = (value.eng ?? "").split(" + ");
  const families = english.map(slotFamily);
  if (!families.some(Boolean)) return { ...value };
  const out: Record<string, string | undefined> = { ...value };
  for (const [locale, text] of Object.entries(value)) {
    const labels = table[locale];
    if (!labels || text === undefined) continue;
    const parts = text.split(" + ");
    if (parts.length !== english.length) continue;
    out[locale] = parts
      .map((part, at) => {
        const family = families[at];
        return family ? slotLabel(labels, family) : part;
      })
      .join(" + ");
  }
  return out;
}

export function relabelSlots<T extends { label: Record<string, string | undefined>; options: { name: Record<string, string | undefined> }[] }>(
  slots: readonly T[],
  table: SlotLabelTable,
): T[] {
  return slots.map((slot) => {
    const family = slotFamily(slot.label.eng ?? "");
    if (!family || slot.options.length === 0) return slot;
    const label = Object.fromEntries(Object.entries(table).map(([locale, labels]) => [locale, slotLabel(labels, family)]));
    return { ...slot, label, options: [{ ...slot.options[0], name: label }] };
  });
}
