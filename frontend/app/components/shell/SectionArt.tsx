import { cn } from "@/lib/cn";
import { ASSETS_URL } from "@/lib/site";
import type { NavItemKey } from "./nav";

export type ArtKey = NavItemKey | "community";

const ART_FILE: Partial<Record<ArtKey, string>> = { memos: "guides", "beat-boogie": "shops", vignettes: "furniture-sets" };

export function sectionArtUrl(section: ArtKey): string {
  return `${ASSETS_URL}/nav/${ART_FILE[section] ?? section}.webp`;
}

export function SectionArt({ section, className }: { section: ArtKey; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={sectionArtUrl(section)}
      alt=""
      width={160}
      height={160}
      loading="lazy"
      decoding="async"
      className={cn("shrink-0 select-none", className)}
    />
  );
}
