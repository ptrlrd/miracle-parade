"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ListChecks } from "lucide-react";
import { Button, buttonClasses } from "@/app/components/ui";
import { cn } from "@/lib/cn";
import type { RecipeFinderData } from "@/lib/recipe-finder";
import { undoLast, useCookList, type CookSnapshot } from "./cook-list-store";
import { CookListSheet } from "./CookListSheet";
import { UndoLine } from "./CookListUndo";

const IDLE_LOAD_MS = 2500;
const IDLE_FALLBACK_MS = 1200;

export interface CookListBarProps {
  data: RecipeFinderData | null;
  siteKeys: ReadonlySet<string> | null;
  failed: boolean;
  onRetry: () => void;
  onNeed: () => void;
}

function changeNote(
  t: ReturnType<typeof useTranslations<"cookList">>,
  before: CookSnapshot["picks"],
  after: CookSnapshot["picks"],
): string {
  const gone = Object.keys(before).filter((key) => !(key in after));
  const added = Object.keys(after).filter((key) => !(key in before));
  const count = Object.keys(after).length;
  if (added.length === 1 && gone.length === 0) return t("announceAdded", { name: after[added[0]].name, count });
  if (gone.length === 1 && added.length === 0) return t("announceRemoved", { name: before[gone[0]].name, count });
  return "";
}

export function CookListBar({ data, siteKeys, failed, onRetry, onNeed }: CookListBarProps) {
  const t = useTranslations("cookList");
  const snapshot = useCookList();
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(snapshot.picks);
  const [announced, setAnnounced] = useState("");
  if (snapshot.picks !== seen) {
    setSeen(snapshot.picks);
    setAnnounced(changeNote(t, seen, snapshot.picks));
  }
  const count = Object.keys(snapshot.picks).length;
  const some = count > 0;
  const visible = some || snapshot.undo !== null;
  useEffect(() => {
    if (!some) return;
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(onNeed, { timeout: IDLE_LOAD_MS });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(onNeed, IDLE_FALLBACK_MS);
    return () => window.clearTimeout(id);
  }, [some, onNeed]);
  useEffect(() => {
    const root = document.documentElement;
    if (visible) root.setAttribute("data-cook-bar", "");
    else root.removeAttribute("data-cook-bar");
    return () => root.removeAttribute("data-cook-bar");
  }, [visible]);
  const close = useCallback(() => setOpen(false), []);
  const undoButton = useRef<HTMLButtonElement>(null);
  const undo = snapshot.undo;
  useEffect(() => {
    if (undo?.kind === "clear") undoButton.current?.focus({ preventScroll: true });
  }, [undo]);
  return (
    <>
      <p role="status" className="sr-only">
        {announced}
      </p>
      <div aria-hidden hidden={!visible} className="h-20" />
      <section
        aria-label={t("barLabel")}
        hidden={!visible}
        className="on-sheet fixed inset-x-4 bottom-[calc(var(--spacing-tabbar)+env(safe-area-inset-bottom)+0.5rem)] z-dock mx-auto flex min-h-[3.25rem] max-w-[40rem] items-center justify-between gap-x-2 rounded-[1.25rem] border-[3px] border-sheet-border bg-sheet px-3.5 py-1 text-small font-extrabold text-ink shadow-[0_4px_0_var(--edge)] lg:bottom-[max(1rem,env(safe-area-inset-bottom))]"
      >
        <p role="status" className="min-w-0 flex-1 leading-tight tabular-nums">
          {undo ? <UndoLine undo={undo} /> : t("picked", { count })}
        </p>
        <button
          ref={undoButton}
          type="button"
          hidden={!undo}
          onClick={undoLast}
          className={cn(buttonClasses({ variant: "quiet", size: "compact" }), "flex-none")}
        >
          {t("undo")}
        </button>
        <Button
          size="compact"
          className="flex-none"
          hidden={!some}
          onClick={() => {
            onNeed();
            setOpen(true);
          }}
        >
          {undo && <ListChecks aria-hidden className="size-5 sm:hidden" strokeWidth={2.6} />}
          <span className={undo ? "max-sm:sr-only" : undefined}>{t("open")}</span>
        </Button>
      </section>
      {open && <CookListSheet onClose={close} data={data} siteKeys={siteKeys} failed={failed} onRetry={onRetry} />}
    </>
  );
}
