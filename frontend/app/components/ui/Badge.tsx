import type { ComponentPropsWithoutRef } from "react";
import { cn } from "@/lib/cn";

export interface BadgeStyle {
  wrap?: boolean;
}

export function badgeClasses({ wrap = false }: BadgeStyle = {}): string {
  return cn(
    "inline-flex items-center gap-1.5 rounded-full border-2 border-line bg-chip px-2.5 py-px text-fine font-extrabold text-ink",
    wrap ? "max-w-full text-left" : "whitespace-nowrap",
  );
}

type TagProps = BadgeStyle & ComponentPropsWithoutRef<"span">;

export function Tag({ wrap, className, ...rest }: TagProps) {
  return <span className={cn(badgeClasses({ wrap }), className)} {...rest} />;
}

export function Badge({ wrap, className, ...rest }: TagProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full bg-panel-edge px-2 text-fine leading-5 font-extrabold text-ink tabular-nums",
        wrap ? "max-w-full text-left" : "whitespace-nowrap",
        className,
      )}
      {...rest}
    />
  );
}

export type StatusKind = "added" | "updated" | "corrected" | "verified" | "curated" | "sample";

const STATUS: Record<StatusKind, string> = {
  added: "bg-tag-positive text-tag-positive-ink",
  verified: "bg-tag-notice text-tag-notice-ink",
  curated: "bg-tag-notice text-tag-notice-ink",
  updated: "bg-tag-warning text-tag-warning-ink",
  corrected: "bg-tag-warning text-tag-warning-ink",
  sample: "bg-tag-warning text-tag-warning-ink",
};

export interface StatusProps extends ComponentPropsWithoutRef<"span"> {
  kind: StatusKind;
}

export function Status({ kind, className, ...rest }: StatusProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-px text-micro leading-[1.125rem] font-extrabold whitespace-nowrap",
        STATUS[kind],
        className,
      )}
      {...rest}
    />
  );
}
