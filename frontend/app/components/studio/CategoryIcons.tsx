import { Crown, Footprints, Glasses, Layers, PersonStanding, Shirt, UserRound, type LucideIcon } from "lucide-react";
import type { ComponentType, SVGProps } from "react";
import type { StudioCategory } from "@/lib/studio-categories";
import { ICON_STROKE } from "./studio-ui";

function Shorts(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M6 4h12l1.5 16h-5.5L12 12l-2 8H4.5z" />
      <path d="M6.4 8h11.2" />
    </svg>
  );
}

function Sock(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M8 3h7v9l4.8 4.2c1.4 1.3.6 3.8-1.6 3.8H9.5C7.8 20 7 18.8 7 17.5z" />
      <path d="M7.7 7h7.6" />
    </svg>
  );
}

const ICONS: Record<StudioCategory, LucideIcon | ComponentType<SVGProps<SVGSVGElement>>> = {
  sets: Layers,
  dress: PersonStanding,
  top: Shirt,
  bottom: Shorts,
  socks: Sock,
  shoes: Footprints,
  headwear: Crown,
  accessories: Glasses,
  appearance: UserRound,
};

export function CategoryIcon({ category }: { category: StudioCategory }) {
  const Icon = ICONS[category];
  return <Icon aria-hidden className="size-6" strokeWidth={ICON_STROKE} />;
}
