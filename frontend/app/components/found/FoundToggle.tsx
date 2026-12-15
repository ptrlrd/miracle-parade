"use client";

import { useTranslations } from "next-intl";
import { useCanTrack, useTracking } from "@/app/components/account/tracking";
import { cn } from "@/lib/cn";
import { UNCOLLECTED_KINDS } from "@/lib/entity-links";
import type { EntityKind } from "@/types/game-data";
import { useFound, useFoundAmong, useFoundReady } from "./found-store";

function Star({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      aria-hidden
      className={cn("size-4 shrink-0", className)}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    >
      <path d="M10 2.2l2.4 5 5.4.7-4 3.8 1 5.4-4.8-2.6-4.8 2.6 1-5.4-4-3.8 5.4-.7z" />
    </svg>
  );
}

function Tick({ className }: { className?: string }) {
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
}

export function FoundToggle({ id, kind, name, variant = "dot", className }: FoundToggleProps) {
  const t = useTranslations("plate");
  const { found, toggle: record } = useFound(id, kind);
  const track = useTracking();
  const popup = useCanTrack() ? undefined : "dialog";
  const toggle = () => track(record);
  if (UNCOLLECTED_KINDS.includes(kind)) return null;
  if (variant === "pill") {
    return (
      <button
        type="button"
        aria-pressed={found}
        aria-haspopup={popup}
        data-found={found}
        onClick={toggle}
        className={cn(
          "inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border-2 px-3.5 sm:min-h-10 font-display text-base leading-none font-extrabold whitespace-nowrap transition-colors duration-150 active:translate-y-px",
          found
            ? "border-action-press bg-action text-action-ink"
            : "border-line bg-chip text-ink hover:border-line-strong",
          className,
        )}
      >
        {found ? <Tick /> : <Star />}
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
      className={cn("group/found inline-flex size-11 cursor-pointer items-center justify-center rounded-full sm:size-10", className)}
    >
      <span
        className={cn(
          "inline-flex size-7 items-center justify-center rounded-full border-2 transition-colors duration-150",
          found
            ? "border-action-press bg-action text-action-ink"
            : "border-line bg-chip text-muted group-hover/found:border-line-strong group-hover/found:text-ink",
        )}
      >
        {found ? <Tick className="size-3.5" /> : <Star className="size-3.5" />}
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
        "inline-flex items-center gap-1 rounded-full bg-action px-2 py-px text-micro leading-[1.125rem] font-extrabold text-action-ink",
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
