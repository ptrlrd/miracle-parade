import type { ReactNode } from "react";
import {
  Armchair,
  Backpack,
  Orbit,
  ScrollText,
  Shapes,
  Shirt,
  Coins,
  Sparkles,
  Store,
  Users,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { TONE_CLASS, type LeafTone } from "./section";

const TONE_ICON: Record<LeafTone, LucideIcon> = {
  neighbors: Users,
  npcs: UserRound,
  gallery: Shapes,
  furniture: Armchair,
  clothing: Shirt,
  recipes: ScrollText,
  starsea: Orbit,
  currencies: Coins,
  shops: Store,
  "starsea-call": Orbit,
  "furniture-sets": Armchair,
  "outfit-sets": Shirt,
  items: Backpack,
  islets: Orbit,
  action: Sparkles,
};

export function SectionMark({
  tone,
  icon,
  className,
}: {
  tone: LeafTone;
  icon?: LucideIcon;
  className?: string;
}) {
  const Glyph = icon ?? TONE_ICON[tone];
  return (
    <span
      aria-hidden
      className={cn(
        "flex flex-none items-center justify-center rounded-[0.5rem] bg-section-bright text-ink",
        TONE_CLASS[tone],
        className,
      )}
    >
      <Glyph className="size-[62%]" strokeWidth={2.4} />
    </span>
  );
}

export interface LeafHeadingProps {
  title: ReactNode;
  tone?: LeafTone;
  icon?: LucideIcon;
  variant?: "panel" | "article";
  count?: number;
  action?: ReactNode;
  as?: "h1" | "h2" | "h3";
  id?: string;
  className?: string;
}

export function LeafHeading({
  title,
  tone = "gallery",
  icon,
  variant = "panel",
  count,
  action,
  as: Heading = "h2",
  id,
  className,
}: LeafHeadingProps) {
  const article = variant === "article";
  return (
    <div
      className={cn(
        "flex items-center gap-2.5",
        article ? "mb-3 border-b-4 border-dotted border-line pb-1.5" : "mb-3",
        className,
      )}
    >
      <SectionMark tone={tone} icon={icon} className={article ? "size-[1.75rem]" : "size-[1.625rem]"} />
      <Heading
        id={id}
        className={cn("min-w-0 text-ink", article ? "text-heading" : "text-headline")}
      >
        {title}
      </Heading>
      {count !== undefined && (
        <span className="self-end pb-0.5 text-sm font-bold text-muted tabular-nums">{count}</span>
      )}
      {action && <div className="ml-auto shrink-0 pl-2 text-right text-sm">{action}</div>}
    </div>
  );
}
