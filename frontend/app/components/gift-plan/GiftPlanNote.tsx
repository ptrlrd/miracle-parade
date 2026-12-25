"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { buttonClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { GIFT_PLAN_HREF } from "@/lib/gift-plan";
import { openInPlace, takePress } from "./plan-nav";

export function GiftPlanNote() {
  const t = useTranslations("giftPlan");
  const button = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (takePress()) button.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-callout bg-note px-4 py-3.5 sm:px-5">
      <p className="min-w-0 flex-1 basis-64 text-small">
        <span className="block font-display text-lead font-extrabold">{t("noteTitle")}</span>
        {t("noteBody")}
      </p>
      <Link
        ref={button}
        href={GIFT_PLAN_HREF}
        onClick={openInPlace}
        className={cn(buttonClasses({ size: "compact" }), "max-sm:w-full")}
      >
        {t("open")}
      </Link>
    </div>
  );
}
