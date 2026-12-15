import type { LeafTone } from "@/app/components/ui";
import type { GuideCategory } from "@/lib/api";

export const GUIDE_TONE: Record<GuideCategory, LeafTone> = {
  basics: "action",
  collecting: "gallery",
  money: "currencies",
  neighbors: "neighbors",
  decorating: "furniture",
  events: "starsea-call",
  other: "items",
};

export function guideTone(category: GuideCategory | null | undefined): LeafTone {
  return category ? GUIDE_TONE[category] : "items";
}
