import { cn } from "@/lib/cn";
import { ASSETS_URL } from "@/lib/site";
import type { NavItemKey } from "./nav";

export function sectionArtUrl(section: NavItemKey): string {
  return `${ASSETS_URL}/nav/${section}.webp`;
}

export function SectionArt({ section, className }: { section: NavItemKey; className?: string }) {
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
