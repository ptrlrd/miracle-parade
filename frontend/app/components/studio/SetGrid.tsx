"use client";

import { useState } from "react";
import { useInView, useSetPortrait } from "@/app/components/character/set-portraits";
import { IconTile } from "@/app/components/ui";
import type { CharacterSet } from "@/lib/character";
import { cn } from "@/lib/cn";
import { DetailsButton, WornMark } from "./PieceCards";
import { useStudio, useStudioNames } from "./studio-context";
import { cardButton } from "./studio-ui";

function PortraitWaiting() {
  return (
    <svg
      viewBox="0 0 80 100"
      aria-hidden
      className="absolute inset-x-[20%] bottom-[5%] h-[84%] w-[60%] text-paper opacity-70 motion-safe:animate-pulse"
      fill="currentColor"
    >
      <ellipse cx="40" cy="95.5" rx="21" ry="3.5" opacity="0.6" />
      <circle cx="40" cy="27" r="21" />
      <path d="M27 52.5c0-4 3-7 7-7h12c4 0 7 3 7 7l4.5 21.5c.7 3.5-2 6.5-5.5 6.5H28c-3.5 0-6.2-3-5.5-6.5Z" />
      <rect x="29.5" y="78" width="8" height="14.5" rx="4" />
      <rect x="42.5" y="78" width="8" height="14.5" rx="4" />
    </svg>
  );
}

function PortraitFallback({ set }: { set: CharacterSet }) {
  const { manifest, wardrobe } = useStudio();
  const pieces = set.pieces.slice(0, 4).flatMap((id) => {
    const piece = manifest.pieces[String(id)];
    return piece ? [piece] : [];
  });
  return (
    <span aria-hidden className="absolute inset-[8%] grid grid-cols-2 content-center gap-1.5">
      {pieces.map((piece) => (
        <IconTile
          key={piece.id}
          entity={{ id: piece.ref, kind: "clothing", icon: wardrobe[piece.id]?.icon }}
          size="fill"
          className="border-paper"
        />
      ))}
    </span>
  );
}

export function SetPicture({ set, className }: { set: CharacterSet; className?: string }) {
  const [spot, setSpot] = useState<HTMLSpanElement | null>(null);
  const seen = useInView(spot, "160px");
  const portrait = useSetPortrait(set.slug, seen);
  return (
    <span
      ref={setSpot}
      className={cn(
        "relative block aspect-[4/5] w-full overflow-hidden rounded-[0.875rem] border-[3px] border-paper bg-tile-blue",
        className,
      )}
    >
      {portrait.src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={portrait.src} alt="" width={360} height={450} className="size-full object-contain" />
      ) : portrait.failed ? (
        <PortraitFallback set={set} />
      ) : (
        <PortraitWaiting />
      )}
    </span>
  );
}

export function SetCard({ set, worn }: { set: CharacterSet; worn: boolean }) {
  const { send, prefs, openDialog, announce } = useStudio();
  const { t, setLabel } = useStudioNames();
  const name = setLabel(set);
  return (
    <li className="relative min-w-0">
      <button
        type="button"
        aria-pressed={worn}
        onClick={() => {
          send({ type: "wearSet", slug: set.slug, keepFeatures: prefs.setFeatures === "mine" });
          announce(t("a11y.nowWearing", { name }));
        }}
        className={cardButton(worn)}
      >
        {worn && <WornMark />}
        <SetPicture set={set} />
        <span className="mt-1.5 line-clamp-2 px-0.5 font-display text-small leading-tight font-extrabold break-words">
          {name}
        </span>
        <span className="mt-auto px-0.5 pt-0.5 text-micro text-muted">
          {t("pieceCount", { count: set.pieces.length })}
        </span>
      </button>
      <DetailsButton
        label={t("details.openFor", { name })}
        onClick={() => openDialog({ name: "set", slug: set.slug })}
      />
    </li>
  );
}
