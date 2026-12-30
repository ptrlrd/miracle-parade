"use client";

import { memo } from "react";
import { useTranslations } from "next-intl";
import { ShoppingBasket } from "lucide-react";
import { cn } from "@/lib/cn";
import { shortKey } from "@/lib/profit";
import { addPick, removePick, useIsPicked } from "./cook-list-store";

function CookListButtonView({
  id,
  name,
  compact = false,
  servings = 1,
  onFull,
  className,
}: {
  id: string;
  name: string;
  compact?: boolean;
  servings?: number;
  onFull?: () => void;
  className?: string;
}) {
  const t = useTranslations("cookList");
  const key = shortKey(id);
  const picked = useIsPicked(key);
  const toggle = () => {
    if (picked) removePick(key);
    else if (addPick(key, name, servings) === "full") onFull?.();
  };
  return (
    <button
      type="button"
      aria-label={t(picked ? "inListLabel" : "addLabel", { name })}
      onClick={toggle}
      className={cn(
        "relative z-lift flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-ctl border-2 px-2 py-1 text-center text-fine leading-tight font-extrabold transition-colors duration-150",
        picked
          ? "border-pick bg-pick text-pick-ink"
          : "border-line-strong bg-transparent text-ink hover:bg-raise",
        compact ? "whitespace-nowrap" : "w-full",
        className,
      )}
    >
      <ShoppingBasket aria-hidden className="size-4 shrink-0" strokeWidth={2.4} />
      <span className="min-w-0 [overflow-wrap:anywhere]">{t(picked ? "inList" : "add")}</span>
    </button>
  );
}

export const CookListButton = memo(CookListButtonView);
