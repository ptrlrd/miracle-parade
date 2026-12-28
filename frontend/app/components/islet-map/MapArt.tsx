"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/cn";
import { turnedSize, type MapSize } from "@/lib/islet-map";

const THEMES = {
  light: "[[data-theme=dark]_&]:hidden",
  dark: "[:root:not([data-theme=dark])_&]:hidden",
} as const;

export function MapArt({
  size,
  art,
  art2x,
  degrees = 0,
  alt,
  onLoad,
  onFail,
}: {
  size: MapSize["size"];
  art: { light: string; dark: string };
  art2x?: { light: string; dark: string };
  degrees?: number;
  alt: string;
  onLoad?: () => void;
  onFail?: () => void;
}) {
  const box = useRef<HTMLSpanElement>(null);
  const { w, h } = turnedSize({ size }, degrees);

  useEffect(() => {
    for (const picture of box.current?.querySelectorAll("img") ?? []) {
      if (!picture.complete || picture.offsetParent === null) continue;
      if (picture.naturalWidth === 0) onFail?.();
      else onLoad?.();
    }
  }, [art, onFail, onLoad]);

  return (
    <span ref={box} className="absolute inset-0 block">
      {(["light", "dark"] as const).map((theme) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={theme}
          src={art[theme]}
          srcSet={art2x && `${art[theme]} 1x, ${art2x[theme]} 2x`}
          alt={alt}
          width={size.w}
          height={size.h}
          loading="lazy"
          draggable={false}
          onLoad={onLoad}
          onError={onFail}
          style={{
            width: `${(size.w / w) * 100}%`,
            height: `${(size.h / h) * 100}%`,
            left: `${(1 - size.w / w) * 50}%`,
            top: `${(1 - size.h / h) * 50}%`,
            transform: degrees ? `rotate(${degrees}deg)` : undefined,
          }}
          className={cn("absolute max-w-none select-none", THEMES[theme])}
        />
      ))}
    </span>
  );
}
