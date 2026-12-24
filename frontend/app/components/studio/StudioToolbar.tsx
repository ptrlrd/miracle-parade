"use client";

import { Bookmark, IdCard, Redo2, RotateCcw, ImageUp, Shuffle, Undo2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useImportAvailable } from "@/app/components/ui/UidImport";
import { cn } from "@/lib/cn";
import { ActionPicker } from "./ActionPicker";
import { useStudio } from "./studio-context";
import { ICON, ICON_STROKE, stageButton } from "./studio-ui";

export function StudioToolbar({
  savedCount,
  unavailable,
  onRandom,
  className,
}: {
  savedCount: number;
  unavailable: ReadonlySet<string>;
  onRandom: () => void;
  className?: string;
}) {
  const t = useTranslations("studio.toolbar");
  const { index, state, send, openDialog, manifest, announce, policy } = useStudio();
  const a11y = useTranslations("studio.a11y");
  const canImport = useImportAvailable();
  return (
    <div role="toolbar" aria-label={t("label")} className={cn("flex min-w-0 flex-wrap items-center gap-1.5", className)}>
      {index && (
        <ActionPicker
          index={index}
          value={state.action}
          unavailable={unavailable}
          onChange={(id) => send({ type: "action", id })}
          className="w-[8.5rem] max-sm:basis-full sm:w-44"
        />
      )}
      {policy.random && (
        <button
          type="button"
          aria-label={t("random")}
          title={t("random")}
          disabled={manifest.sets.length < 2}
          onClick={onRandom}
          className={stageButton()}
        >
          <Shuffle aria-hidden className={ICON} strokeWidth={ICON_STROKE} />
        </button>
      )}
      <button
        type="button"
        aria-label={t("undo")}
        title={t("undo")}
        aria-keyshortcuts="Control+Z Meta+Z"
        disabled={state.past.length === 0}
        onClick={() => {
          send({ type: "undo" });
          announce(a11y("undid"));
        }}
        className={stageButton()}
      >
        <Undo2 aria-hidden className={ICON} strokeWidth={ICON_STROKE} />
      </button>
      <button
        type="button"
        aria-label={t("redo")}
        title={t("redo")}
        aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z Control+Y"
        disabled={state.future.length === 0}
        onClick={() => {
          send({ type: "redo" });
          announce(a11y("redid"));
        }}
        className={stageButton(false, "max-sm:hidden")}
      >
        <Redo2 aria-hidden className={ICON} strokeWidth={ICON_STROKE} />
      </button>
      <button
        type="button"
        aria-label={t("reset")}
        title={t("reset")}
        onClick={() => send({ type: "reset" })}
        className={stageButton()}
      >
        <RotateCcw aria-hidden className={ICON} strokeWidth={ICON_STROKE} />
      </button>
      {policy.imports && (
        <button
          type="button"
          aria-label={t("scan")}
          title={t("scan")}
          onClick={() => openDialog({ name: "scan" })}
          className={stageButton()}
        >
          <ImageUp aria-hidden className={ICON} strokeWidth={ICON_STROKE} />
        </button>
      )}
      {policy.imports && canImport && (
        <button
          type="button"
          aria-label={t("uid")}
          title={t("uid")}
          onClick={() => openDialog({ name: "uid" })}
          className={stageButton()}
        >
          <IdCard aria-hidden className={ICON} strokeWidth={ICON_STROKE} />
        </button>
      )}
      <button
        type="button"
        aria-label={t("saved", { count: savedCount })}
        title={t("saved", { count: savedCount })}
        onClick={() => openDialog({ name: "saved" })}
        className={cn(stageButton(), "ml-auto")}
      >
        <Bookmark aria-hidden className={ICON} strokeWidth={ICON_STROKE} />
        {savedCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 grid h-5 min-w-5 place-items-center rounded-tag border-2 border-chip bg-action px-1 text-micro leading-none font-extrabold text-action-ink tabular-nums">
            {savedCount}
          </span>
        )}
      </button>
    </div>
  );
}
