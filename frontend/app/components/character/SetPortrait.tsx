"use client";

import { useState, type ReactNode } from "react";
import { useInView, useSetPortrait } from "./set-portraits";

export function SetPortrait({
  setSlug,
  fallback,
}: {
  setSlug: string;
  fallback: ReactNode;
}) {
  const [spot, setSpot] = useState<HTMLSpanElement | null>(null);
  const seen = useInView(spot);
  const portrait = useSetPortrait(setSlug, seen).src;
  if (!portrait) {
    return (
      <span ref={setSpot} className="block">
        {fallback}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={portrait}
      alt=""
      width={240}
      height={300}
      className="aspect-[16/11] w-full rounded-[0.875rem] bg-tile object-contain"
    />
  );
}
