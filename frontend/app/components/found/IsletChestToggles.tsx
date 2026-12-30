"use client";

import { useTranslations } from "next-intl";
import { useCanTrack, useTracking } from "@/app/components/account/tracking";
import { useIcon } from "@/app/components/islet-map/use-icon";
import { cn } from "@/lib/cn";
import { ISLET_CHESTS, isletChestKey, type IsletChest } from "@/lib/islet-chests";
import { CHEST_ICONS } from "@/lib/islet-icons";
import { useFound } from "./found-store";
import { Tick } from "./FoundToggle";

type Variant = "card" | "icon" | "pill";

const WORDS = {
  chest: { short: "chest", long: "chestOpened", name: "chestOpenedOn" },
  "rare-chest": { short: "rareChest", long: "rareChestOpened", name: "rareChestOpenedOn" },
} as const satisfies Record<IsletChest, Record<string, string>>;

const BUTTON: Record<Variant, string> = {
  card: "min-w-0 flex-1 flex-col justify-center gap-1 px-1 py-1.5 text-micro leading-tight hover:bg-raise",
  icon: "w-11 flex-col justify-center gap-0.5 text-micro leading-none hover:bg-raise",
  pill: "gap-2 bg-raise px-3.5 text-small leading-none whitespace-nowrap hover:bg-night-3",
};

const PICTURE: Record<Variant, string> = { card: "size-8", icon: "size-8", pill: "size-7" };

function ChestToggle({
  isletId,
  name,
  chest,
  variant,
}: {
  isletId: string;
  name: string;
  chest: IsletChest;
  variant: Variant;
}) {
  const t = useTranslations("isletChests");
  const { found: opened, toggle } = useFound(isletChestKey(isletId, chest), "islet");
  const track = useTracking();
  const popup = useCanTrack() ? undefined : "dialog";
  const picture = useIcon(CHEST_ICONS[chest]);
  const words = WORDS[chest];
  const onPicture = variant === "icon" && picture !== null;
  return (
    <button
      type="button"
      aria-pressed={opened}
      aria-haspopup={popup}
      aria-label={t(words.name, { name })}
      title={t(words.long)}
      data-chest={chest}
      data-found={opened}
      onClick={() => track(toggle)}
      className={cn(
        "inline-flex min-h-11 cursor-pointer items-center rounded-ctl font-extrabold text-ink transition-colors duration-150",
        BUTTON[variant],
      )}
    >
      <span className={cn("flex flex-none items-center", onPicture ? "relative" : "gap-1.5", variant === "card" && "min-h-8")}>
        {picture && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            {...picture}
            alt=""
            width={96}
            height={96}
            loading="lazy"
            draggable={false}
            className={cn("object-contain select-none", PICTURE[variant], !opened && "opacity-75 saturate-75")}
          />
        )}
        <span
          className={cn(
            "inline-flex size-5 flex-none items-center justify-center rounded-tag border-2",
            opened ? "border-lantern bg-action text-action-ink" : "border-line-strong bg-chip",
            onPicture && "absolute -right-1 -bottom-1",
          )}
        >
          {opened && <Tick className="size-3" />}
        </span>
      </span>
      {!onPicture && (
        <span className={variant === "pill" ? undefined : "max-w-full text-center [overflow-wrap:anywhere]"}>
          {t(variant === "pill" ? words.long : words.short)}
        </span>
      )}
    </button>
  );
}

export function IsletChestToggles({
  isletId,
  name,
  variant,
  className,
}: {
  isletId: string;
  name: string;
  variant: Variant;
  className?: string;
}) {
  return (
    <div className={cn("flex", variant === "pill" ? "flex-wrap gap-2" : "relative z-lift", variant === "icon" && "max-md:flex-col", className)}>
      {ISLET_CHESTS.map((chest) => (
        <ChestToggle key={chest} isletId={isletId} name={name} chest={chest} variant={variant} />
      ))}
    </div>
  );
}
