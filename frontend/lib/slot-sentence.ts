import type { SlotFamily } from "@/lib/produce-meat";

const BLENDER = "Blender";
const GRADED_SLOTS = {
  both: { rare: "dish.slotRareProduce", stellar: "dish.slotStellarProduce" },
  blender: { rare: "dish.slotRareCrop", stellar: "dish.slotStellarCrop" },
  meat: { rare: "dish.slotRareMeat", stellar: "dish.slotMeat" },
} as const;
const OPEN_SLOTS = { both: "dish.slotProduceMeat", blender: "dish.slotBlender", meat: "dish.slotMeat" } as const;

export function slotSentence(family: SlotFamily, cookware: string | undefined) {
  const takes = family.half === "both" && cookware === BLENDER ? "blender" : family.half;
  return family.grade ? GRADED_SLOTS[takes][family.grade] : OPEN_SLOTS[takes];
}
