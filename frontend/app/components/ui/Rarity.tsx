import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

export interface RarityProps {
  rarity: number | null | undefined;
  max?: number;
  className?: string;
}

const STAR = "M6 .9l1.5 3.2 3.5.4-2.6 2.4.7 3.5L6 8.6 2.9 10.4l.7-3.5L1 4.5l3.5-.4z";

export function Rarity({ rarity, max = 5, className }: RarityProps) {
  const t = useTranslations("common");
  const unknown = rarity == null;
  return (
    <svg
      viewBox={`0 0 ${max * 12} 12`}
      role="img"
      aria-label={unknown ? t("rarityUnknown") : t("rarity", { count: rarity })}
      className={cn("h-3 w-auto shrink-0 text-ink", className)}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.1"
      strokeLinejoin="round"
    >
      {Array.from({ length: max }, (_, i) => (
        <path
          key={i}
          d={STAR}
          transform={`translate(${i * 12} 0.4)`}
          fill={!unknown && i < rarity ? "currentColor" : "none"}
          strokeDasharray={unknown ? "1.5 1.4" : undefined}
          opacity={!unknown && i >= rarity ? 0.55 : undefined}
        />
      ))}
    </svg>
  );
}
