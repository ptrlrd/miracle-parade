import type { ComponentPropsWithoutRef } from "react";
import { cn } from "@/lib/cn";

export interface BadgeStyle {
  wrap?: boolean;
}

export function badgeClasses({ wrap = false }: BadgeStyle = {}): string {
  return cn(
    "inline-flex items-center gap-1.5 rounded-tag bg-raise px-2.5 py-px text-fine font-bold text-ink",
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
        "inline-flex items-center gap-1 rounded-tag bg-panel-edge px-2 text-fine leading-5 font-bold text-ink tabular-nums",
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
        "inline-flex items-center rounded-tag px-2 py-px text-micro leading-[1.125rem] font-bold whitespace-nowrap",
        STATUS[kind],
        className,
      )}
      {...rest}
    />
  );
}
