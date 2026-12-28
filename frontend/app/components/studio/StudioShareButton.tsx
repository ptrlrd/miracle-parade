"use client";

import { useSyncExternalStore } from "react";
import { Share2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCharacterManifest } from "@/app/components/character/manifest-store";
import { useNeighborManifest } from "@/app/components/character/neighbor-manifest-store";
import { buttonClasses } from "@/app/components/ui";
import { cn } from "@/lib/cn";
import { readWho, type DressPerson } from "@/lib/dress-characters";
import { WEAR_EVENT } from "@/lib/studio-return";
import { SHARE_EVENT } from "./studio-ui";

function subscribeToLocation(onChange: () => void): () => void {
  window.addEventListener(WEAR_EVENT, onChange);
  window.addEventListener("popstate", onChange);
  return () => {
    window.removeEventListener(WEAR_EVENT, onChange);
    window.removeEventListener("popstate", onChange);
  };
}

export function StudioShareButton({ people, className }: { people: readonly DressPerson[]; className?: string }) {
  const t = useTranslations("studio.share");
  const search = useSyncExternalStore(
    subscribeToLocation,
    () => window.location.search,
    () => "",
  );
  const who = readWho(search, people);
  const character = who.kind === "character" ? who.character : null;
  const player = useCharacterManifest(character === null);
  const neighbor = useNeighborManifest(character);
  const ready = (character ? neighbor : player).status === "ready";
  if (!ready) return null;
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(SHARE_EVENT))}
      className={cn(buttonClasses({ variant: "secondary" }), className)}
    >
      <Share2 aria-hidden className="size-4" strokeWidth={2.5} />
      {t("header")}
    </button>
  );
}
