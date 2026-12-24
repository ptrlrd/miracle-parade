"use client";

import { Shirt } from "lucide-react";
import { useTranslations } from "next-intl";
import { buttonClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { useDressHref, type DressSource } from "./use-dress-href";

export function PassportDress({ source, className }: { source: DressSource; className?: string }) {
  const t = useTranslations("marketBoard.card.dress");
  const href = useDressHref(source);
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Link href={href} className={cn(buttonClasses({ variant: "primary" }), "min-h-11 w-full sm:w-fit")}>
        <Shirt aria-hidden className="size-4 flex-none" strokeWidth={2.5} />
        <span className="whitespace-normal">{source ? t("change") : t("button")}</span>
      </Link>
      <p className="max-w-measure text-fine text-muted">{source ? t("changeNote") : t("note")}</p>
    </div>
  );
}

export function PassportDressLink({ source }: { source: DressSource }) {
  const t = useTranslations("marketBoard.card.dress");
  const href = useDressHref(source);
  return (
    <Link href={href} className={cn(buttonClasses({ variant: "secondary" }), "min-h-11 w-full justify-center sm:w-fit")}>
      <Shirt aria-hidden className="size-4 flex-none" strokeWidth={2.5} />
      <span className="whitespace-normal">{source ? t("change") : t("button")}</span>
    </Link>
  );
}
