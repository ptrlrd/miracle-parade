import { SpecimenArt } from "@/app/components/art/SpecimenArt";
import { cn } from "@/lib/cn";
import { hashString, type ArtSource } from "@/lib/placeholder-art";

const SIZES = {
  xs: "size-7 border-2",
  sm: "size-9 border-2",
  md: "size-12 border-[3px]",
  lg: "size-[3.75rem] border-[3px]",
  xl: "size-24 border-4",
  fill: "aspect-square w-full border-[3px]",
} as const;

const RADIUS = {
  xs: "rounded-tag",
  sm: "rounded-[0.625rem]",
  md: "rounded-[0.875rem]",
  lg: "rounded-tile",
  xl: "rounded-[1.5rem]",
  fill: "rounded-ctl",
} as const;

const PORTRAIT_TONES = [
  "bg-tile-pink",
  "bg-tile-blue",
  "bg-tile-green",
  "bg-tile-plum",
  "bg-tile-yellow",
  "bg-tile-coral",
];

export function tileTone(source: ArtSource): string {
  switch (source.kind) {
    case "neighbor":
      return PORTRAIT_TONES[hashString(source.id) % PORTRAIT_TONES.length];
    case "critter":
      return source.category === "fish"
        ? "bg-tile-blue"
        : source.category === "bug"
          ? "bg-tile-plum"
          : "bg-tile-coral";
    case "crop":
      return "bg-tile-green";
    case "forage":
      return "bg-tile-coral";
    case "furniture":
    case "furniture-set":
      return "bg-tile-plum";
    case "clothing":
    case "outfit-set":
      return "bg-tile-blue";
    case "recipe":
      return "bg-tile-yellow";
    case "planetoid":
      return "bg-tile-green";
    case "currency":
      return "bg-tile-yellow";
    case "shop":
      return "bg-tile";
    case "banner":
    case "islet":
      return "bg-tile-green";
    case "item":
      return "bg-tile-yellow";
  }
}

export interface IconTileProps {
  entity?: ArtSource;
  size?: keyof typeof SIZES;
  round?: boolean;
  tone?: string;
  label?: string;
  className?: string;
  eager?: boolean;
}

export function IconTile({ entity, size = "md", round, tone, label, className, eager }: IconTileProps) {
  if (!entity) {
    return (
      <span
        aria-hidden
        className={cn(
          "inline-flex shrink-0 border-dashed border-rule-strong",
          SIZES[size],
          RADIUS[size],
          className,
        )}
      />
    );
  }
  const isRound = round ?? entity.kind === "neighbor";
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center overflow-hidden border-snow",
        SIZES[size],
        isRound ? "rounded-full" : RADIUS[size],
        tone ?? tileTone(entity),
        className,
      )}
    >
      <SpecimenArt
        source={entity}
        label={label}
        eager={eager}
        className={entity.kind === "islet" && entity.icon ? "size-full" : "size-[78%]"}
      />
    </span>
  );
}
