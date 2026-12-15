"use client";

import { Share2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCharacterManifest } from "@/app/components/character/manifest-store";
import { buttonClasses } from "@/app/components/ui";
import { cn } from "@/lib/cn";
import { SHARE_EVENT } from "./studio-ui";

export function StudioShareButton({ className }: { className?: string }) {
  const t = useTranslations("studio.share");
  const ready = useCharacterManifest().status === "ready";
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
