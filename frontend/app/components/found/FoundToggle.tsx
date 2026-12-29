"use client";

import type { Ref } from "react";
import { useTranslations } from "next-intl";
import { CircleCheck } from "lucide-react";
import { useCanTrack, useTracking } from "@/app/components/account/tracking";
import { cn } from "@/lib/cn";
import { UNCOLLECTED_KINDS } from "@/lib/entity-links";
import type { EntityKind } from "@/types/game-data";
import { useFound, useFoundAmong, useFoundReady, useFoundTally } from "./found-store";

export function Tick({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      aria-hidden
      className={cn("size-4 shrink-0", className)}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4.5 10.5l3.8 3.8 7.2-8.3" />
    </svg>
  );
}

export interface FoundToggleProps {
  id: string;
  kind: EntityKind;
  name: string;
  variant?: "pill" | "dot";
  className?: string;
  buttonRef?: Ref<HTMLButtonElement>;
  onMarked?: () => void;
}

export function FoundToggle({ id, kind, name, variant = "dot", className, buttonRef, onMarked }: FoundToggleProps) {
  const t = useTranslations("plate");
  const { found, toggle: record } = useFound(id, kind);
  const track = useTracking();
  const popup = useCanTrack() ? undefined : "dialog";
  const toggle = () =>
    track(() => {
      const wasFound = found;
      record();
      if (!wasFound) onMarked?.();
    });
  if (UNCOLLECTED_KINDS.includes(kind)) return null;
  if (variant === "pill") {
    return (
      <button
        ref={buttonRef}
        type="button"
        aria-pressed={found}
        aria-haspopup={popup}
        data-found={found}
        onClick={toggle}
        className={cn(
          "inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-ctl px-[1.125rem] text-small leading-none font-extrabold whitespace-nowrap transition-colors duration-150",
          found ? "bg-raise text-ink hover:bg-night-3" : "bg-action text-action-ink hover:bg-action-press",
          className,
        )}
      >
        {found ? <Tick className="text-lantern" /> : <CircleCheck aria-hidden className="size-4 shrink-0" />}
        <span>{t(found ? "found" : "markFoundShort")}</span>
        <span className="sr-only">: {name}</span>
      </button>
    );
  }
  return (
    <button
      type="button"
      aria-pressed={found}
      aria-haspopup={popup}
      data-found={found}
      aria-label={t(found ? "unmarkFound" : "markFound", { name })}
      title={t(found ? "found" : "markFoundShort")}
      onClick={toggle}
      className={cn("group/found inline-flex size-11 cursor-pointer items-center justify-center rounded-ctl", className)}
    >
      <span
        className={cn(
          "inline-flex size-7 items-center justify-center rounded-ctl border-2 transition-colors duration-150",
          found
            ? "border-lantern bg-action text-action-ink"
            : "border-line-strong bg-chip text-muted group-hover/found:text-ink",
        )}
      >
        {found ? <Tick className="size-3.5" /> : <CircleCheck aria-hidden className="size-3.5" />}
      </span>
    </button>
  );
}

export function FoundTag({ id, kind, className }: { id: string; kind: EntityKind; className?: string }) {
  const t = useTranslations("plate");
  const { found } = useFound(id, kind);
  if (!found) return null;
  return (
    <span
      data-found="true"
      className={cn(
        "inline-flex items-center gap-1 rounded-tag bg-action px-2 py-px text-micro leading-[1.125rem] font-extrabold text-action-ink",
        className,
      )}
    >
      <Tick className="size-3" />
      {t("found")}
    </span>
  );
}

export function FoundCount({ ids, className }: { ids: readonly string[]; className?: string }) {
  const ready = useFoundReady();
  const count = useFoundAmong(ids);
  return <span className={cn("tabular-nums", className)}>{ready ? count : "–"}</span>;
}

const PIECE_KINDS: readonly EntityKind[] = ["furniture"];

export function useFoundPieces(ids: readonly string[]): { found: number; total: number; complete: boolean } | null {
  const signedIn = useCanTrack();
  const marked = useFoundTally(PIECE_KINDS);
  const found = useFoundAmong(ids);
  const total = ids.length;
  if (!signedIn || marked === 0 || total === 0) return null;
  return { found, total, complete: found === total };
}

export function SetComplete({
  ids,
  size = "md",
  className,
}: {
  ids: readonly string[];
  size?: "sm" | "md";
  className?: string;
}) {
  const t = useTranslations("plate");
  if (!useFoundPieces(ids)?.complete) return null;
  return (
    <span
      data-set-complete
      role="img"
      aria-label={t("setComplete")}
      title={t("setComplete")}
      className={cn(
        "inline-flex items-center justify-center bg-action text-action-ink",
        size === "sm" ? "size-5 rounded-tag" : "size-7 rounded-ctl border-2 border-lantern",
        className,
      )}
    >
      <Tick className="size-3.5" />
    </span>
  );
}
