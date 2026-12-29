"use client";

import { Ellipsis, Redo2, Undo2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { useStudio } from "./studio-context";
import { ICON, ICON_STROKE, stageButton } from "./studio-ui";

export function useHistorySteps(): { undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean } {
  const { state, send, announce } = useStudio();
  const t = useTranslations("studio.a11y");
  return {
    undo: () => {
      send({ type: "undo" });
      announce(t("undid"));
    },
    redo: () => {
      send({ type: "redo" });
      announce(t("redid"));
    },
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
  };
}

export function StudioToolbar({
  moreOpen,
  onMore,
  className,
}: {
  moreOpen: boolean;
  onMore: () => void;
  className?: string;
}) {
  const t = useTranslations("studio.toolbar");
  const steps = useHistorySteps();
  return (
    <div role="toolbar" aria-label={t("label")} className={cn("flex items-center gap-1.5", className)}>
      <button
        type="button"
        aria-label={t("undo")}
        title={t("undo")}
        aria-keyshortcuts="Control+Z Meta+Z"
        disabled={!steps.canUndo}
        onClick={steps.undo}
        className={stageButton()}
      >
        <Undo2 aria-hidden className={ICON} strokeWidth={ICON_STROKE} />
      </button>
      <button
        type="button"
        aria-label={t("redo")}
        title={t("redo")}
        aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z Control+Y"
        disabled={!steps.canRedo}
        onClick={steps.redo}
        className={stageButton(false, "max-lg:hidden")}
      >
        <Redo2 aria-hidden className={ICON} strokeWidth={ICON_STROKE} />
      </button>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={moreOpen}
        onClick={onMore}
        className="inline-flex h-11 max-w-32 flex-none cursor-pointer items-center gap-1.5 rounded-ctl border-2 border-line bg-chip px-2.5 font-display text-small font-extrabold text-ink transition-colors duration-150 hover:border-line-strong"
      >
        <Ellipsis aria-hidden className={cn(ICON, "flex-none")} strokeWidth={ICON_STROKE} />
        <span className="truncate">{t("more")}</span>
      </button>
    </div>
  );
}
