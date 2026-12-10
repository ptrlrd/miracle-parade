import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { rarityTier } from "@/lib/rarity";

export interface RarityProps {
  rarity: number | null | undefined;
  className?: string;
}

export function Rarity({ rarity, className }: RarityProps) {
  const t = useTranslations("common");
  const tier = rarityTier(rarity);
  return (
    <span data-tier={tier ?? undefined} className={cn("rarity-chip", className)}>
      {tier ? t(`tiers.${tier}`) : t("rarity", { count: rarity ?? 0 })}
    </span>
  );
}
