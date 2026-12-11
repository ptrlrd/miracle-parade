"use client";

import type { ReactNode } from "react";
import { useSetPortrait } from "./set-portraits";

export function SetPortrait({
  setSlug,
  fallback,
}: {
  setSlug: string;
  fallback: ReactNode;
}) {
  const portrait = useSetPortrait(setSlug);
  if (!portrait) return fallback;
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
