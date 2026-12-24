"use client";

import { useEffect, useId, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown } from "lucide-react";
import { RecipePicker } from "@/app/components/tools/RecipePicker";
import { useFinder } from "@/app/components/tools/recipe-finder-store";
import { Button, buttonClasses } from "@/app/components/ui";
import { cn } from "@/lib/cn";
import type { RecipeFinderData, RecipeMode } from "@/lib/recipe-finder";

export const COOK_ANCHOR = "cook";

function subscribeHash(onChange: () => void): () => void {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

export function useCookHash(): boolean {
  return useSyncExternalStore(
    subscribeHash,
    () => window.location.hash === `#${COOK_ANCHOR}`,
    () => false,
  );
}

export interface CookPanelProps {
  data: RecipeFinderData | null;
  failed: boolean;
  openByDefault: boolean;
  picked: boolean;
  summary: { ready: number; almost: number } | null;
  onMode: (mode: RecipeMode) => void;
  onClear: () => void;
  onRetry: () => void;
  onOpen: () => void;
}

export function CookPanel({
  data,
  failed,
  openByDefault,
  picked,
  summary,
  onMode,
  onClear,
  onRetry,
  onOpen,
}: CookPanelProps) {
  const t = useTranslations("recipeFinder");
  const uid = useId();
  const hashOpen = useCookHash();
  const { mode } = useFinder();
  const [toggled, setToggled] = useState<boolean | null>(null);
  const open = toggled ?? (hashOpen || openByDefault);
  const bodyId = `${uid}-body`;
  useEffect(() => {
    if (open) onOpen();
  }, [open, onOpen]);

  return (
    <section id={COOK_ANCHOR} aria-labelledby={`${uid}-title`} className="panel flex scroll-mt-20 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 id={`${uid}-title`} className="min-w-0 grow text-subhead">
          {t(mode === "crafting" ? "cook.titleCrafting" : "cook.title")}
        </h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setToggled(!open)}
          className={buttonClasses({ variant: "secondary", size: "touch" })}
        >
          {t(mode === "crafting" ? "cook.toggleCrafting" : "cook.toggle")}
          <ChevronDown aria-hidden className={cn("size-4 transition-transform", open && "rotate-180")} strokeWidth={3} />
        </button>
      </div>
      {(summary || picked) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {summary && (
            <p role="status" className="min-w-0 flex-1 text-small font-extrabold tabular-nums">
              {t("barSummary", { ready: summary.ready, almost: summary.almost })}
            </p>
          )}
          {picked && (
            <Button variant="quiet" size="touch" className="ms-auto" onClick={onClear}>
              {t("clearIngredients")}
            </Button>
          )}
        </div>
      )}
      {!open && <p className="text-small text-muted">{t(`cook.hint.${mode}`)}</p>}
      <div id={bodyId} hidden={!open}>
        {open &&
          (data ? (
            <RecipePicker ingredients={data.ingredients} onMode={onMode} />
          ) : failed ? (
            <div role="alert" className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <p className="min-w-0 flex-1 basis-56 font-bold">{t("cook.failed")}</p>
              <Button variant="secondary" size="touch" onClick={onRetry}>
                {t("cook.retry")}
              </Button>
            </div>
          ) : (
            <p role="status" className="text-small text-muted">
              {t("cook.loading")}
            </p>
          ))}
      </div>
    </section>
  );
}
