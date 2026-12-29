"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useAccount } from "@/app/components/account/account-store";
import { Button, chipClasses } from "@/app/components/ui";
import { cn } from "@/lib/cn";
import type { IsletChestList } from "./use-islet-chests";

const NOT_KNOWN = "–";

export function EveryChestOpened({ onShowAll }: { onShowAll: () => void }) {
  const t = useTranslations("isletChests");
  return (
    <div className="panel flex flex-col items-start gap-4 py-6">
      <h2 className="text-subhead">{t("allDone")}</h2>
      <Button onClick={onShowAll}>{t("showAll")}</Button>
    </div>
  );
}

export function IsletChestProgress({
  list,
  onlyLeft,
  onOnlyLeft,
}: {
  list: Pick<IsletChestList, "total" | "chests" | "rareChests">;
  onlyLeft: boolean;
  onOnlyLeft: (on: boolean) => void;
}) {
  const t = useTranslations("isletChests");
  const status = useAccount().status;
  const [asked, setAsked] = useState(onlyLeft);
  if (onlyLeft && !asked) setAsked(true);
  const { total, chests, rareChests } = list;
  const offered = status === "signedIn" || status === "loading" || onlyLeft || asked;
  if (!offered || total === 0) return null;
  const rareText =
    rareChests === total ? t("rareAll", { total }) : t("rareCount", { count: rareChests ?? NOT_KNOWN, total });
  const chestText =
    chests === total ? t("chestAll", { total }) : t("chestCount", { count: chests ?? NOT_KNOWN, total });
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1.5 max-lg:order-last max-lg:w-full max-lg:justify-between lg:mr-auto lg:flex-1">
      <p role="status" className="flex min-w-0 flex-wrap gap-x-1.5 max-lg:flex-1 max-lg:basis-40 text-small font-bold tabular-nums">
        <span>
          {rareText} <span aria-hidden>·</span>
        </span>
        <span>{chestText}</span>
      </p>
      <button
        type="button"
        aria-pressed={onlyLeft}
        onClick={() => onOnlyLeft(!onlyLeft)}
        className={cn(chipClasses({ pressed: onlyLeft, touch: true }), "flex-none")}
      >
        {t("showLeft")}
      </button>
    </div>
  );
}
