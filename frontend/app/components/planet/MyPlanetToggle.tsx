"use client";

import { useTranslations } from "next-intl";
import { useTracking } from "@/app/components/account/tracking";
import { cn } from "@/lib/cn";
import { setMyPlanet, useMyPlanet } from "./my-planet";

export function MyPlanetToggle({ id, className }: { id: string; className?: string }) {
  const t = useTranslations("planet");
  const mine = useMyPlanet() === id;
  const track = useTracking();
  return (
    <button
      type="button"
      aria-pressed={mine}
      onClick={() => track(() => setMyPlanet(mine ? "" : id))}
      className={cn(
        "inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border-2 px-3.5 text-small font-extrabold whitespace-nowrap",
        mine ? "border-action bg-action text-action-ink" : "border-line-strong bg-paper text-ink",
        className,
      )}
    >
      {mine ? t("isMine") : t("setMine")}
    </button>
  );
}
