export const RARITY_TIERS = ["common", "rare", "stellar"] as const;
export type RarityTier = (typeof RARITY_TIERS)[number];

export function rarityTier(rarity: number | null | undefined): RarityTier | null {
  if (rarity == null || rarity === 1) return "common";
  if (rarity === 2) return "rare";
  if (rarity === 3) return "stellar";
  return null;
}
