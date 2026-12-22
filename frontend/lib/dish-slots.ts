import type { DishSlot, Localized } from "@/types/game-data";

const COUNT_SUFFIX = /\s*[×x]\s*\d+\s*$/;

function withoutCount(label: Localized): Localized {
  return Object.fromEntries(Object.entries(label).map(([locale, text]) => [locale, text.replace(COUNT_SUFFIX, "")]));
}

function counted(label: Localized, qty: number): Localized {
  return Object.fromEntries(Object.entries(withoutCount(label)).map(([locale, text]) => [locale, `${text} ×${qty}`]));
}

function sameKind(a: DishSlot, b: DishSlot): boolean {
  return (
    a.grade === b.grade &&
    a.options.length === b.options.length &&
    a.options.every((option, at) => option.name.eng === b.options[at].name.eng) &&
    withoutCount(a.label).eng === withoutCount(b.label).eng
  );
}

export function mergeSlots(slots: readonly DishSlot[]): DishSlot[] {
  const merged: DishSlot[] = [];
  for (const slot of slots) {
    const earlier = merged.find((each) => sameKind(each, slot));
    if (!earlier) {
      merged.push(slot);
      continue;
    }
    const at = merged.indexOf(earlier);
    const qty = earlier.qty + slot.qty;
    const label = counted(earlier.label, qty);
    merged[at] = { ...earlier, qty, label };
  }
  return merged;
}
