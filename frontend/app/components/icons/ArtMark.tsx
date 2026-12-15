import { cn } from "@/lib/cn";
import { MOBAI_ICON_URL } from "@/lib/site";
import { SectionArt, type ArtKey } from "@/app/components/shell/SectionArt";
import { DRAWN, isDrawn, type DrawnName } from "./drawn";

export type MarkName = DrawnName | ArtKey | "mobai";

export function DrawnIcon({ name, className }: { name: DrawnName; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden className={cn("art drawn shrink-0", className)}>
      {DRAWN[name].art}
    </svg>
  );
}

export function ArtMark({ name, className }: { name: MarkName; className?: string }) {
  if (name === "mobai") {
    return (
      <span aria-hidden className={cn("drawn-tile drawn-tile-tan", className)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={MOBAI_ICON_URL}
          alt=""
          width={100}
          height={100}
          loading="lazy"
          decoding="async"
          className="size-[80%] object-contain"
        />
      </span>
    );
  }
  if (!isDrawn(name)) return <SectionArt section={name} className={cn("rounded-[28%]", className)} />;
  return (
    <span aria-hidden className={cn("drawn-tile", `drawn-tile-${DRAWN[name].tone}`, className)}>
      <DrawnIcon name={name} className="size-[84%]" />
    </span>
  );
}

export function TitleMark({ name, className }: { name: MarkName; className?: string }) {
  return <ArtMark name={name} className={cn("size-10 sm:size-11", className)} />;
}
