"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { buttonClasses } from "@/app/components/ui";
import { cn } from "@/lib/cn";

const SLOW_AFTER = 8000;

export type StageTrouble = "loading" | "failed" | "no3d";

export function canShow3d(): boolean {
  try {
    return document.createElement("canvas").getContext("webgl2") !== null;
  } catch {
    return false;
  }
}

export function StageState({
  state,
  name,
  onRetry,
}: {
  state: StageTrouble;
  name: string | null;
  onRetry: () => void;
}) {
  const t = useTranslations("studio.stage");
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (state !== "loading") return;
    const timer = window.setTimeout(() => setSlow(true), SLOW_AFTER);
    return () => {
      window.clearTimeout(timer);
      setSlow(false);
    };
  }, [state]);
  const waiting = slow ? t("slow") : name ? t("loading", { name }) : t("loadingYou");
  const broken = state === "no3d" ? t("no3d") : name ? t("failed", { name }) : t("failedYou");
  return (
    <div className="pointer-events-none absolute inset-0 z-lift grid place-items-center px-4 pt-12 pb-3 text-center">
      <div
        role="status"
        className="inline-flex max-w-full flex-col items-center gap-2 rounded-ctl border border-line-strong bg-chip px-4 py-2 font-display text-small font-extrabold text-balance text-ink"
      >
        <span className="inline-flex items-center gap-2.5">
          {state === "loading" && (
            <span aria-hidden className="size-2.5 flex-none rounded-ctl bg-action motion-safe:animate-pulse" />
          )}
          {state === "loading" ? waiting : broken}
        </span>
        {state === "failed" && (
          <button
            type="button"
            onClick={onRetry}
            className={cn(buttonClasses({ size: "compact" }), "pointer-events-auto")}
          >
            {t("retry")}
          </button>
        )}
      </div>
    </div>
  );
}
