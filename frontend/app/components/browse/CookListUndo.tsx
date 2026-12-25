"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { undoLast, type CookUndo, type CookUndoKind } from "./cook-list-store";

export function undoText(t: ReturnType<typeof useTranslations<"cookList">>, undo: CookUndo): string {
  if (undo.kind === "clear") return t("cleared", { count: undo.count });
  if (undo.kind === "remove") return t("removed", { name: undo.name ?? "" });
  return undo.already && undo.already > 0
    ? t("addedSome", { added: undo.count, already: undo.already })
    : t("addedMany", { count: undo.count });
}

const NAME_MARK = "\u0000";

export function UndoLine({ undo }: { undo: CookUndo }) {
  const t = useTranslations("cookList");
  if (undo.kind !== "remove") return <span className="line-clamp-2">{undoText(t, undo)}</span>;
  const [before, after = ""] = t("removed", { name: NAME_MARK }).split(NAME_MARK);
  return (
    <span className="flex min-w-0 whitespace-pre">
      <span className="flex-none">{before}</span>
      <span className="truncate">{undo.name ?? ""}</span>
      <span className="flex-none">{after}</span>
    </span>
  );
}

export function CookListUndo({
  undo,
  focusKind,
  onUndo = undoLast,
  className,
}: {
  undo: CookUndo;
  focusKind?: CookUndoKind;
  onUndo?: () => void;
  className?: string;
}) {
  const t = useTranslations("cookList");
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (focusKind && undo.kind === focusKind) button.current?.focus({ preventScroll: true });
  }, [undo, focusKind]);
  return (
    <span className={cn("flex min-w-0 flex-wrap items-center gap-x-2", className)}>
      <span className="min-w-0 [overflow-wrap:anywhere]">{undoText(t, undo)}</span>
      <button
        ref={button}
        type="button"
        onClick={onUndo}
        className="link inline-flex min-h-11 cursor-pointer items-center font-extrabold"
      >
        {t("undo")}
      </button>
    </span>
  );
}
